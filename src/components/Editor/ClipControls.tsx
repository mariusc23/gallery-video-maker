import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";

import type { Photo, SlotCropConfig } from "@/types";

import { slideStartFrame } from "@/app/slideNavigation";
import { pausePlayer, seekPlayer } from "@/components/Preview/playerBridge";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Slider } from "@/components/ui/slider";
import { beginPointerGesture, recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import {
  BASE_FPS,
  clipFrameCount,
  clipLength,
  clipRange,
  formatClipTime,
  MIN_TRIM_FRAMES,
  storedSpeed,
  type TrimPoint,
  trimPointOffset,
} from "@/utils/clipTiming";

import { CLIP_SPEED_OPTIONS, speedLabel } from "./clipSpeedOptions";

interface ClipControlsProps {
  crop: SlotCropConfig;
  photo: Photo;
  slideId: string;
  slotIndex: number;
}

export function ClipControls({
  crop,
  photo,
  slideId,
  slotIndex,
}: ClipControlsProps) {
  const updateSlotCrop = useGalleryStore((state) => state.updateSlotCrop);
  const total = clipFrameCount(photo);
  const range = clipRange(photo, crop);
  const hasAudio = photo.video?.hasAudio ?? false;
  const seekPoint = useRef<TrimPoint>("start");
  const seekRequest = useRef(0);

  useEffect(() => () => cancelAnimationFrame(seekRequest.current), []);

  const showTrimPoint = (point: TrimPoint) => {
    seekPoint.current = point;
    if (seekRequest.current) return;
    seekRequest.current = requestAnimationFrame(() => {
      seekRequest.current = 0;
      const { slides } = useGalleryStore.getState();
      const slide = slides.find((s) => s.id === slideId);
      if (!slide) return;
      seekPlayer(
        slideStartFrame(slides, slideId) +
          trimPointOffset(slide, slotIndex, photo, seekPoint.current)
      );
    });
  };

  const handleTrim = ([trimStart, trimEnd]: number[]) => {
    recordChange(
      "Trim clip",
      () => updateSlotCrop(slideId, slotIndex, { trimEnd, trimStart }),
      { mergeKey: `trim:${slideId}:${slotIndex}` }
    );
    if (trimStart !== range.start) showTrimPoint("start");
    else if (trimEnd !== range.end) showTrimPoint("end");
  };

  const handleTrimPointerDown = () => {
    beginPointerGesture("Trim clip");
    pausePlayer();
  };

  const handleSpeed = (value: string) => {
    const speed = Number(value);
    if (speed === range.speed) return;
    recordChange(`Set clip speed to ${speedLabel(speed)}`, () =>
      updateSlotCrop(slideId, slotIndex, { speed: storedSpeed(speed) })
    );
  };

  const handleToggleMute = () =>
    recordChange(crop.muted ? "Unmute clip" : "Mute clip", () =>
      updateSlotCrop(slideId, slotIndex, { muted: !crop.muted })
    );

  return (
    <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium">Trim</span>
        <span className="text-muted-foreground tabular-nums">
          {formatClipTime(range.start)}–{formatClipTime(range.end)} ·{" "}
          {(clipLength(range) / BASE_FPS).toFixed(1)}s
        </span>
      </div>
      <Slider
        aria-label="Trim clip"
        disabled={total < 2}
        max={total}
        min={0}
        minStepsBetweenThumbs={Math.max(
          1,
          Math.min(MIN_TRIM_FRAMES, total - 1)
        )}
        onPointerDown={handleTrimPointerDown}
        onValueChange={handleTrim}
        step={1}
        value={[range.start, range.end]}
      />
      <SegmentedControl
        aria-label="Clip speed"
        onChange={handleSpeed}
        options={CLIP_SPEED_OPTIONS}
        value={String(range.speed)}
      />
      {hasAudio && (
        <Button
          aria-pressed={!crop.muted}
          className="h-7 w-full text-xs"
          onClick={handleToggleMute}
          size="sm"
          variant="outline"
        >
          {crop.muted ? (
            <>
              <VolumeX className="mr-1 h-3 w-3" />
              Muted
            </>
          ) : (
            <>
              <Volume2 className="mr-1 h-3 w-3" />
              Sound on
            </>
          )}
        </Button>
      )}
    </div>
  );
}
