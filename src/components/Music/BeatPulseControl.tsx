import { Field, Hint } from "@/components/Layout/Panel";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useGalleryStore } from "@/store/useGalleryStore";

const PULSE_OPTIONS = [
  { label: "Off", value: "0" },
  { label: "Subtle", value: "0.02" },
  { label: "Medium", value: "0.04" },
  { label: "Strong", value: "0.07" },
];

export function BeatPulseControl() {
  const pulse = useGalleryStore((state) => state.settings.beatPulse);
  const updateSettings = useGalleryStore((state) => state.updateSettings);
  const hasBeats = useGalleryStore((state) =>
    state.audioTracks.some((track) => (track.beats?.length ?? 0) > 0)
  );
  const nearest = PULSE_OPTIONS.reduce((best, option) =>
    Math.abs(Number(option.value) - pulse) <
    Math.abs(Number(best.value) - pulse)
      ? option
      : best
  );

  return (
    <Field label="Pulse on the beat">
      <SegmentedControl
        aria-label="Pulse on the beat"
        disabled={!hasBeats}
        onChange={(value) => updateSettings({ beatPulse: Number(value) })}
        options={PULSE_OPTIONS}
        value={nearest.value}
      />
      <Hint>
        {hasBeats
          ? "Zooms the whole frame in a little on each beat."
          : "Detect the beats of a song first."}
      </Hint>
    </Field>
  );
}
