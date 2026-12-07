import { useMemo } from "react";
import {
  AbsoluteFill,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import { beatPulseScale, sortedTimelineBeats } from "@/audio/beatPulse";
import { slideFrameLayout, slideRangeInFrames } from "@/export/exportTimeline";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS } from "@/utils/clipTiming";

import { MusicTracks } from "./MusicTracks";
import { SlideRenderer } from "./SlideRenderer";

export const VideoComposition: React.FC = () => {
  const slides = useGalleryStore((state) => state.slides);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const pulse = useGalleryStore((state) => state.settings.beatPulse);
  const beats = useMemo(() => sortedTimelineBeats(audioTracks), [audioTracks]);
  const layout = useMemo(() => slideFrameLayout(slides, BASE_FPS), [slides]);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = beatPulseScale(frame / fps, beats, pulse);
  const premountFrames = fps;
  const { end, start } = slideRangeInFrames(
    layout,
    frame,
    frame + premountFrames
  );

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
        {slides.slice(start, end).map((slide, offset) => (
          <Sequence
            durationInFrames={slide.duration}
            from={layout[start + offset].startFrame}
            key={slide.id}
            premountFor={premountFrames}
          >
            <SlideRenderer slide={slide} />
          </Sequence>
        ))}
      </AbsoluteFill>
      <MusicTracks />
    </>
  );
};
