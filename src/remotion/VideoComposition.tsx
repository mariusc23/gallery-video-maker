import { useMemo } from "react";
import {
  AbsoluteFill,
  Series,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { beatPulseScale, sortedTimelineBeats } from "@/audio/beatPulse";
import { useGalleryStore } from "@/store/useGalleryStore";

import { MusicTracks } from "./MusicTracks";
import { SlideRenderer } from "./SlideRenderer";

export const VideoComposition: React.FC = () => {
  const slides = useGalleryStore((state) => state.slides);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const pulse = useGalleryStore((state) => state.settings.beatPulse);
  const beats = useMemo(() => sortedTimelineBeats(audioTracks), [audioTracks]);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = beatPulseScale(frame / fps, beats, pulse);

  if (slides.length === 0) {
    return (
      <div
        style={{
          alignItems: "center",
          backgroundColor: "#000",
          color: "#fff",
          display: "flex",
          fontFamily: "sans-serif",
          fontSize: 48,
          height: "100%",
          justifyContent: "center",
          width: "100%",
        }}
      >
        No slides to preview
      </div>
    );
  }

  return (
    <>
      <AbsoluteFill
        style={scale > 1 ? { transform: `scale(${scale})` } : undefined}
      >
        <Series>
          {slides.map((slide) => (
            <Series.Sequence durationInFrames={slide.duration} key={slide.id}>
              <SlideRenderer slide={slide} />
            </Series.Sequence>
          ))}
        </Series>
      </AbsoluteFill>
      <MusicTracks />
    </>
  );
};
