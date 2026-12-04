import type { CaptionPosition } from "@/types";

import { Button } from "@/components/ui/button";

const POSITIONS: { label: string; value: CaptionPosition }[] = [
  { label: "Top", value: "top" },
  { label: "Center", value: "center" },
  { label: "Bottom", value: "bottom" },
];

interface CaptionPositionPickerProps {
  onChange: (position: CaptionPosition) => void;
  value: CaptionPosition | null;
}

export function CaptionPositionPicker({
  onChange,
  value,
}: CaptionPositionPickerProps) {
  return (
    <div className="flex gap-1" role="group">
      {POSITIONS.map((position) => (
        <Button
          aria-pressed={value === position.value}
          className="h-8 flex-1 text-xs"
          key={position.value}
          onClick={() => onChange(position.value)}
          size="sm"
          variant={value === position.value ? "default" : "outline"}
        >
          {position.label}
        </Button>
      ))}
    </div>
  );
}
