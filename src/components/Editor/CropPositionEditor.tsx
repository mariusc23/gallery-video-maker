import { Crosshair } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { MotionFrame, Photo, SlotCropConfig, SlotMotion } from "@/types";

import { FramedMedia } from "@/components/Motion/FramedMedia";
import {
  MotionControls,
  type MotionTarget,
} from "@/components/Motion/MotionControls";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS, clipRange } from "@/utils/clipTiming";
import { canPan, framingAt, panFraming, viewportRect } from "@/utils/framing";

interface CropPositionEditorProps {
  cropConfig: SlotCropConfig;
  onOpenChange: (open: boolean) => void;
  onUpdate: (updates: Partial<SlotCropConfig>) => void;
  open: boolean;
  photo: Photo;
  slideDuration: number;
  slotAspect: number;
}

export function CropPositionEditor({
  cropConfig,
  onOpenChange,
  onUpdate,
  open,
  photo,
  slideDuration,
  slotAspect,
}: CropPositionEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<MotionFrame | null>(null);
  const [target, setTarget] = useState<MotionTarget>("start");
  const [playProgress, setPlayProgress] = useState<null | number>(null);
  const [pickingSubject, setPickingSubject] = useState(false);
  const setPhotoSubject = useGalleryStore((state) => state.setPhotoSubject);
  const { motion, objectFit } = cropConfig;
  const isPlaying = playProgress !== null;

  const savedFraming: MotionFrame = motion
    ? motion[target]
    : { offsetX: cropConfig.offsetX, offsetY: cropConfig.offsetY, scale: 1 };
  const framing = isPlaying
    ? framingAt(cropConfig, playProgress)
    : (draft ?? savedFraming);
  const slotSize = { height: 1, width: slotAspect };
  const pannable = canPan(objectFit, savedFraming, photo, slotSize);
  const canDrag = !isPlaying && !pickingSubject && (pannable.x || pannable.y);
  const view = viewportRect(objectFit, framing, photo, slotSize);
  const subjectSpot = photo.subject && {
    left: ((photo.subject.x * photo.width - view.x) / view.width) * 100,
    top: ((photo.subject.y * photo.height - view.y) / view.height) * 100,
  };

  useEffect(() => {
    if (!isPlaying) return;
    const seconds = slideDuration / BASE_FPS;
    const startedAt = performance.now();
    let request = 0;
    const tick = (now: number) => {
      const progress = (now - startedAt) / 1000 / seconds;
      if (progress >= 1) {
        setPlayProgress(null);
        return;
      }
      setPlayProgress(progress);
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [isPlaying, slideDuration]);

  const saveFraming = (next: MotionFrame) => {
    if (motion) {
      onUpdate({ motion: { ...motion, [target]: next } });
    } else {
      onUpdate({ offsetX: next.offsetX, offsetY: next.offsetY });
    }
  };

  const handleMotionChange = (
    next: SlotMotion | undefined,
    options: { mergeKey?: string } = {}
  ) => {
    recordChange("Adjust motion", () => onUpdate({ motion: next }), options);
  };

  const handlePointerDown = (event: React.PointerEvent) => {
    if (pickingSubject) {
      const box = event.currentTarget.getBoundingClientRect();
      const share = (offset: number, length: number) =>
        Math.min(1, Math.max(0, offset / length));
      setPhotoSubject(photo.id, {
        x: share(
          view.x + ((event.clientX - box.left) / box.width) * view.width,
          photo.width
        ),
        y: share(
          view.y + ((event.clientY - box.top) / box.height) * view.height,
          photo.height
        ),
      });
      setPickingSubject(false);
      return;
    }
    if (!canDrag) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraft(savedFraming);
  };

  const handlePointerMove = (event: React.PointerEvent) => {
    const box = containerRef.current;
    if (!draft || !box) return;
    setDraft(
      panFraming(objectFit, draft, photo, slotSize, {
        x: event.movementX / box.clientWidth,
        y: event.movementY / box.clientHeight,
      })
    );
  };

  const handlePointerUp = () => {
    if (!draft) return;
    saveFraming(draft);
    setDraft(null);
  };

  const handleReset = () => {
    saveFraming({ ...savedFraming, offsetX: 0, offsetY: 0 });
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="max-w-lg"
        onEscapeKeyDown={(event) => {
          if (!pickingSubject) return;
          event.preventDefault();
          setPickingSubject(false);
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {motion
              ? `Adjust ${target === "start" ? "Start" : "End"} Framing`
              : "Adjust Crop Position"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div
            className={`relative mx-auto touch-none overflow-hidden rounded-lg bg-black ${pickingSubject ? "cursor-crosshair" : canDrag ? "cursor-move" : ""}`}
            onPointerCancel={handlePointerUp}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            ref={containerRef}
            style={{
              aspectRatio: slotAspect,
              width: `min(100%, ${50 * slotAspect}vh)`,
            }}
          >
            <FramedMedia
              aspect={slotAspect}
              framing={framing}
              objectFit={objectFit}
              photo={photo}
              videoStartSeconds={clipRange(photo, cropConfig).start / BASE_FPS}
            />

            {subjectSpot &&
              subjectSpot.left >= 0 &&
              subjectSpot.left <= 100 &&
              subjectSpot.top >= 0 &&
              subjectSpot.top <= 100 && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute size-6 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgb(0_0_0/0.5)]"
                  data-testid="subject-marker"
                  style={{
                    left: `${subjectSpot.left}%`,
                    top: `${subjectSpot.top}%`,
                  }}
                />
              )}

            {canDrag && !draft && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="rounded-full bg-black/50 px-3 py-1 text-sm text-white">
                  Drag to adjust
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              aria-pressed={pickingSubject}
              onClick={() => setPickingSubject(!pickingSubject)}
              size="sm"
              variant={pickingSubject ? "secondary" : "outline"}
            >
              <Crosshair />
              Set subject
            </Button>
            {photo.subject && (
              <Button
                onClick={() => setPhotoSubject(photo.id, undefined)}
                size="sm"
                variant="ghost"
              >
                Use detected
              </Button>
            )}
          </div>

          <div className="text-muted-foreground text-sm">
            {pickingSubject ? (
              <p>
                Click the part of the photo to keep in view. Crops and Ken Burns
                motion move toward it on every slide that shows this photo.
              </p>
            ) : canDrag ? (
              <p>
                Drag the picture to adjust which part is visible.
                {pannable.x && " Pan left/right."}
                {pannable.y && " Pan up/down."}
              </p>
            ) : objectFit === "contain" && !motion ? (
              <p>
                The whole picture is shown. Switch to Fill to crop it, or turn
                on motion to zoom in.
              </p>
            ) : (
              <p>This fits the slot exactly. Zoom in to choose a part of it.</p>
            )}
          </div>

          <MotionControls
            crop={cropConfig}
            isPlaying={isPlaying}
            onMotionChange={handleMotionChange}
            onTargetChange={setTarget}
            onTogglePlay={() => setPlayProgress(isPlaying ? null : 0)}
            photo={photo}
            slotAspect={slotAspect}
            target={target}
          />

          <div className="flex justify-between">
            <Button
              disabled={
                !canDrag ||
                (savedFraming.offsetX === 0 && savedFraming.offsetY === 0)
              }
              onClick={handleReset}
              variant="outline"
            >
              Reset to Center
            </Button>
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
