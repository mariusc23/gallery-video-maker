import type { CaptionPosition } from "@/types";

import { OptionSwitch } from "@/components/Layout/OptionSwitch";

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
    <OptionSwitch
      aria-label="Caption position"
      onChange={onChange}
      options={POSITIONS}
      value={value}
    />
  );
}
