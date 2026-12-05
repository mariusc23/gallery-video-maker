import { Pause, Play } from "lucide-react";

import type { Photo, SlotCropConfig, SlotMotion } from "@/types";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { beginPointerGesture } from "@/store/history";
import { MAX_MOTION_SCALE } from "@/utils/framing";
import {
  directedMotion,
  MOTION_DIRECTIONS,
  type MotionDirection,
} from "@/utils/motionEditing";
import { createSlotMotion } from "@/utils/motionPresets";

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
      motion ? undefined : createSlotMotion("gentle", crop, photo, 0)
    );
  };

  const handleDirection = (direction: MotionDirection) => {
    onMotionChange(directedMotion(direction, crop, photo, slotAspect));
  };

  const handleZoom = (value: number[]) => {
    if (!motion) return;
    onMotionChange(
      { ...motion, [target]: { ...motion[target], scale: value[0] } },
      { mergeKey: `motion-zoom:${target}` }
    );
  };

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between">
        <div>
          <Label>Ken Burns motion</Label>
          <p className="text-muted-foreground text-xs">
            {motion
              ? "Moves from the start framing to the end framing over the slide"
              : "Slowly zoom and pan across the picture"}
          </p>
        </div>
        <Button onClick={handleToggle} size="sm" variant="outline">
          {motion ? "Turn off" : "Turn on"}
        </Button>
      </div>

      {motion && (
        <>
          <div className="flex flex-wrap gap-1">
            {MOTION_DIRECTIONS.map((direction) => (
              <Button
                className="h-7 px-2 text-xs"
                key={direction.value}
                onClick={() => handleDirection(direction.value)}
                size="sm"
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
            <Button
              aria-label={isPlaying ? "Stop preview" : "Play motion"}
              onClick={onTogglePlay}
              size="icon-sm"
              title={isPlaying ? "Stop preview" : "Play motion"}
              variant="outline"
            >
              {isPlaying ? <Pause /> : <Play />}
            </Button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Zoom</Label>
              <span className="text-muted-foreground text-sm">
                {motion[target].scale.toFixed(2)}×
              </span>
            </div>
            <Slider
              max={MAX_MOTION_SCALE}
              min={1}
              onPointerDown={() => beginPointerGesture("Adjust motion")}
              onValueChange={handleZoom}
              step={0.01}
              value={[motion[target].scale]}
            />
          </div>
        </>
      )}
    </div>
  );
}
