import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useGalleryStore } from "@/store/useGalleryStore";

const PULSE_OPTIONS = [
  { label: "Off", value: 0 },
  { label: "Subtle", value: 0.02 },
  { label: "Medium", value: 0.04 },
  { label: "Strong", value: 0.07 },
];

export function BeatPulseControl() {
  const pulse = useGalleryStore((state) => state.settings.beatPulse);
  const updateSettings = useGalleryStore((state) => state.updateSettings);
  const hasBeats = useGalleryStore((state) =>
    state.audioTracks.some((track) => (track.beats?.length ?? 0) > 0)
  );
  const nearest = PULSE_OPTIONS.reduce((best, option) =>
    Math.abs(option.value - pulse) < Math.abs(best.value - pulse)
      ? option
      : best
  );

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="text-sm font-medium">Pulse on the beat</div>
      <p className="text-muted-foreground text-xs">
        {hasBeats
          ? "Zooms the whole frame in a little on each beat."
          : "Detect the beats of a track first."}
      </p>
      <Select
        disabled={!hasBeats}
        onValueChange={(value) => updateSettings({ beatPulse: Number(value) })}
        value={String(nearest.value)}
      >
        <SelectTrigger aria-label="Pulse on the beat" className="h-8 w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PULSE_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={String(option.value)}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
