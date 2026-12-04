import { useMemo } from "react";
import { Html5Audio, Sequence, useVideoConfig } from "remotion";

import type { AudioTrack } from "@/types";

import {
  clipSoundRanges,
  type MusicEnvelopeContext,
  musicGainAt,
  musicSpan,
} from "@/audio/musicEnvelope";
import { useGalleryStore } from "@/store/useGalleryStore";

export const MusicTracks: React.FC = () => {
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const slides = useGalleryStore((state) => state.slides);
  const photos = useGalleryStore((state) => state.photos);
  const { durationInFrames, fps } = useVideoConfig();

  const context = useMemo<MusicEnvelopeContext>(
    () => ({
      duckRanges: clipSoundRanges(slides, photos),
      videoDuration: durationInFrames / fps,
    }),
    [durationInFrames, fps, photos, slides]
  );

  return audioTracks.map((track) => (
    <MusicTrack context={context} fps={fps} key={track.id} track={track} />
  ));
};

function MusicTrack({
  context,
  fps,
  track,
}: {
  context: MusicEnvelopeContext;
  fps: number;
  track: AudioTrack;
}) {
  const span = musicSpan(track, context.videoDuration);
  if (!span) return null;

  const from = Math.round(span.start * fps);
  const frames = Math.max(1, Math.round(span.end * fps) - from);
  return (
    <Sequence durationInFrames={frames} from={from} layout="none">
      <Html5Audio
        durationInFrames={frames}
        src={track.url}
        trimBefore={Math.round(span.sourceStart * fps)}
        volume={(frame) => musicGainAt(track, (from + frame) / fps, context)}
      />
    </Sequence>
  );
}
