import type { SwitchOption } from "@/components/Layout/OptionSwitch";

import { CLIP_SPEEDS } from "@/utils/clipTiming";

const FRACTIONS: Record<number, string> = { 0.25: "¼", 0.5: "½" };

export function speedLabel(speed: number): string {
  return `${FRACTIONS[speed] ?? speed}×`;
}

export const CLIP_SPEED_OPTIONS: SwitchOption<string>[] = CLIP_SPEEDS.map(
  (speed) => ({
    label: speedLabel(speed),
    title: `Play at ${speed}× speed`,
    value: String(speed),
  })
);
