import type { TitlePlacement as Placement } from "@/utils/arrangeByDate";

import { OptionSwitch } from "@/components/Layout/OptionSwitch";

interface TitlePlacementProps {
  onChange: (placement: Placement) => void;
  value: Placement;
}

const PLACEMENTS: { label: string; value: Placement }[] = [
  { label: "Plain slide", value: "slide" },
  { label: "Blurred slide", value: "blurred" },
  { label: "Over first slide", value: "overlay" },
];

export function TitlePlacement({ onChange, value }: TitlePlacementProps) {
  return (
    <OptionSwitch
      aria-label="Title placement"
      onChange={onChange}
      options={PLACEMENTS}
      value={value}
    />
  );
}
