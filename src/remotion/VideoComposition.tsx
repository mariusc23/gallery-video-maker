import { useEffect, useMemo } from "react";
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
import { prefetchSlideImages } from "./previewImages";
import { SlideRenderer } from "./SlideRenderer";

const PREFETCH_SECONDS = 5;

export const VideoComposition: React.FC = () => {
  const slides = useGalleryStore((state) => state.slides);
  const photos = useGalleryStore((state) => state.photos);
  const settings = useGalleryStore((state) => state.settings);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const pulse = useGalleryStore((state) => state.settings.beatPulse);
  const beats = useMemo(() => sortedTimelineBeats(audioTracks), [audioTracks]);
  const layout = useMemo(() => slideFrameLayout(slides, BASE_FPS), [slides]);
  const frame = useCurrentFrame();
  const { fps, height, width } = useVideoConfig();
  const scale = beatPulseScale(frame / fps, beats, pulse);
  const premountFrames = fps;
  const { end, start } = slideRangeInFrames(
    layout,
    frame,
    frame + premountFrames
  );
  const prefetch = slideRangeInFrames(
    layout,
    frame,
    frame + PREFETCH_SECONDS * fps
  );

  useEffect(() => {
    for (let index = prefetch.start; index < prefetch.end; index++) {
      prefetchSlideImages(slides[index], photos, settings, { height, width });
    }
  }, [height, photos, prefetch.end, prefetch.start, settings, slides, width]);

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
