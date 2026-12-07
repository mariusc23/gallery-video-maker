import type { TitlePlacement as Placement } from "@/utils/arrangeByDate";

import { Button } from "@/components/ui/button";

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
    <div aria-label="Title placement" className="flex gap-2" role="group">
      {PLACEMENTS.map((placement) => (
        <Button
          aria-pressed={value === placement.value}
          className="flex-1 px-2"
          key={placement.value}
          onClick={() => onChange(placement.value)}
          size="sm"
          type="button"
          variant={value === placement.value ? "default" : "outline"}
        >
          {placement.label}
        </Button>
      ))}
    </div>
  );
}
