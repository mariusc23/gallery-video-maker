import { Button } from "@mariusc23/react/button";
import { IconButton } from "@mariusc23/react/icon-button";
import { Slider } from "@mariusc23/react/slider";
import { Tabs, TabsList, TabsTrigger } from "@mariusc23/react/tabs";
import { Pause, Play } from "lucide-react";

import type { Photo, SlotCropConfig, SlotMotion } from "@/types";

import { SwitchField } from "@/components/Layout/Panel";
import { beginPointerGesture } from "@/store/history";
import { MAX_MOTION_SCALE } from "@/utils/framing";
import {
  directedMotion,
  MOTION_DIRECTIONS,
  type MotionDirection,
} from "@/utils/motionEditing";
import { motionFromStill } from "@/utils/motionPresets";

export type MotionTarget = "end" | "start";

interface MotionControlsProps {
  crop: SlotCropConfig;
  isPlaying: boolean;
  onMotionChange: (
    motion: SlotMotion | undefined,
    options?: { mergeKey?: string }
  ) => void;
  onTargetChange: (target: MotionTarget) => void;
  onTogglePlay: () => void;
  photo: Photo;
  slotAspect: number;
  target: MotionTarget;
}

export function MotionControls({
  crop,
  isPlaying,
  onMotionChange,
  onTargetChange,
  onTogglePlay,
  photo,
  slotAspect,
  target,
}: MotionControlsProps) {
  const { motion } = crop;

  const handleToggle = () => {
    onMotionChange(
      motion ? undefined : motionFromStill(crop, photo, slotAspect)
    );
  };

  const handleDirection = (direction: MotionDirection) => {
    onMotionChange(directedMotion(direction, crop, photo, slotAspect));
  };

  const handleZoom = (scale: number) => {
    if (!motion) return;
    onMotionChange(
      { ...motion, [target]: { ...motion[target], scale } },
      { mergeKey: `motion-zoom:${target}` }
    );
  };

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <SwitchField
        checked={motion !== undefined}
        hint={
          motion
            ? "Moves from the start framing to the end framing over the slide"
            : "Slowly zoom and pan across the picture"
        }
        label="Ken Burns motion"
        onChange={handleToggle}
      />

      {motion && (
        <>
          <div className="flex flex-wrap gap-1">
            {MOTION_DIRECTIONS.map((direction) => (
              <Button
                key={direction.value}
                onClick={() => handleDirection(direction.value)}
                size="xs"
                variant="secondary"
              >
                {direction.label}
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Tabs
              onValueChange={(value) => onTargetChange(value as MotionTarget)}
              value={target}
            >
              <TabsList>
                <TabsTrigger value="start">Start</TabsTrigger>
                <TabsTrigger value="end">End</TabsTrigger>
              </TabsList>
            </Tabs>
            <IconButton
              label={isPlaying ? "Stop preview" : "Play motion"}
              onClick={onTogglePlay}
              size="icon"
              variant="outline"
            >
              {isPlaying ? <Pause /> : <Play />}
            </IconButton>
          </div>

          <Slider
            formatValue={(scale) => `${scale.toFixed(2)}×`}
            label="Zoom"
            max={MAX_MOTION_SCALE}
            min={1}
            onPointerDownCapture={() => beginPointerGesture("Adjust motion")}
            onValueChange={handleZoom}
            step={0.01}
            value={motion[target].scale}
          />
        </>
      )}
    </div>
  );
}
