import { Slider } from "@mariusc23/react/slider";
import { useEffect, useRef } from "react";

import type { Photo, SlotCropConfig } from "@/types";

import { slideStartFrame } from "@/app/slideNavigation";
import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import { FieldGroup, SwitchField } from "@/components/Layout/Panel";
import { pausePlayer, seekPlayer } from "@/components/Preview/playerBridge";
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
    <div className="space-y-3 rounded-lg border p-2.5">
      <FieldGroup
        label="Trim"
        value={`${formatClipTime(range.start)}–${formatClipTime(range.end)} · ${(clipLength(range) / BASE_FPS).toFixed(1)}s`}
      >
        <Slider
          disabled={total < 2}
          getAriaLabel={(index) => (index === 0 ? "Clip start" : "Clip end")}
          max={total}
          min={0}
          minStepsBetweenValues={Math.max(
            1,
            Math.min(MIN_TRIM_FRAMES, total - 1)
          )}
          onPointerDownCapture={handleTrimPointerDown}
          onValueChange={handleTrim}
          step={1}
          thumbCollisionBehavior="none"
          value={[range.start, range.end]}
        />
      </FieldGroup>
      <OptionSwitch
        aria-label="Clip speed"
        onChange={handleSpeed}
        options={CLIP_SPEED_OPTIONS}
        value={String(range.speed)}
      />
      {hasAudio && (
        <SwitchField
          checked={!crop.muted}
          label="Sound"
          onChange={handleToggleMute}
        />
      )}
    </div>
  );
}
