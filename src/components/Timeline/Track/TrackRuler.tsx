import { memo } from "react";

import { formatRulerTime, rulerTicks } from "./trackGeometry";

export const TrackRuler = memo(function TrackRuler({
  height,
  inset,
  pixelsPerSecond,
  totalSeconds,
}: {
  height: number;
  inset: number;
  pixelsPerSecond: number;
  totalSeconds: number;
}) {
  const { labelStep, tickStep } = rulerTicks(pixelsPerSecond);
  const labelCount = Math.floor(totalSeconds / labelStep) + 1;

  return (
    <div
      className="text-muted-foreground relative cursor-text border-b text-[10px]"
      style={{
        backgroundImage:
          "linear-gradient(to right, currentColor 1px, transparent 1px)",
        backgroundPosition: `${inset}px 100%`,
        backgroundRepeat: "repeat-x",
        backgroundSize: `${tickStep * pixelsPerSecond}px 4px`,
        height,
      }}
    >
      {Array.from({ length: labelCount }, (_, i) => {
        const seconds = i * labelStep;
        return (
          <span
            className="absolute bottom-0 border-l border-current pb-1 pl-1 leading-none"
            key={seconds}
            style={{ left: inset + seconds * pixelsPerSecond }}
          >
            {formatRulerTime(seconds)}
          </span>
        );
      })}
    </div>
  );
});
