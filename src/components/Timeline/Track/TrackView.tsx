import type { PointerEvent as ReactPointerEvent } from "react";

import {
  ChevronDown,
  ChevronRight,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { timelineBeats } from "@/audio/beats";
import {
  currentPlayerFrame,
  seekPlayer,
  subscribePlayerFrame,
} from "@/components/Preview/playerBridge";
import { Button } from "@/components/ui/button";
import { frameAspect } from "@/data/layouts";
import { slideFrameLayout } from "@/export/exportTimeline";
import { beginPointerGesture } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS, clipSlideDuration } from "@/utils/clipTiming";

import { MusicLane } from "./MusicLane";
import { SlideBlock } from "./SlideBlock";
import {
  audioTrackSpan,
  clampZoom,
  clipTrimEndForDuration,
  fitZoom,
  followPlayhead,
  frameToX,
  resizedDuration,
  snapSeconds,
  xToFrame,
  zoomScrollLeft,
} from "./trackGeometry";
import { TrackRuler } from "./TrackRuler";

const INSET = 8;
const RULER_HEIGHT = 22;
const SLIDE_LANE_HEIGHT = 60;
const MUSIC_LANE_HEIGHT = 36;
const BEAT_SNAP_TOLERANCE = 1;
const ZOOM_STEP = 1.5;
const COLLAPSED_KEY = "track-view-collapsed";

export function TrackView() {
  const slides = useGalleryStore((state) => state.slides);
  const photos = useGalleryStore((state) => state.photos);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const settings = useGalleryStore((state) => state.settings);
  const currentSlideId = useGalleryStore((state) => state.currentSlideId);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const isPlaying = useGalleryStore((state) => state.isPlaying);

  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(COLLAPSED_KEY) === "true"
  );
  const [pixelsPerSecond, setPixelsPerSecond] = useState(40);

  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(pixelsPerSecond);
  const playingRef = useRef(isPlaying);
  const pendingScrollRef = useRef<null | number>(null);

  const layout = useMemo(() => slideFrameLayout(slides, BASE_FPS), [slides]);
  const totalFrames = slides.reduce((sum, slide) => sum + slide.duration, 0);
  const beats = useMemo(
    () => audioTracks.flatMap(timelineBeats).sort((a, b) => a - b),
    [audioTracks]
  );
  const contentSeconds = Math.max(
    totalFrames / BASE_FPS,
    ...audioTracks.map((track) => audioTrackSpan(track).end)
  );
  const contentWidth = INSET * 2 + contentSeconds * pixelsPerSecond + 160;
  const aspect = frameAspect(settings.aspectRatio);
  const visible = !collapsed && (slides.length > 0 || audioTracks.length > 0);

  const placePlayhead = useCallback((frame: number) => {
    const playhead = playheadRef.current;
    const scroller = scrollRef.current;
    if (!playhead) return;
    const x = INSET + frameToX(frame, zoomRef.current);
    playhead.style.transform = `translateX(${x}px)`;
    if (playingRef.current && scroller) {
      const next = followPlayhead(x, scroller.scrollLeft, scroller.clientWidth);
      if (next !== scroller.scrollLeft) scroller.scrollLeft = next;
    }
  }, []);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => subscribePlayerFrame(placePlayhead), [placePlayhead]);

  useEffect(
    () =>
      useGalleryStore.subscribe((state, previous) => {
        if (state.playheadFrame !== previous.playheadFrame) {
          placePlayhead(state.playheadFrame);
        }
      }),
    [placePlayhead]
  );

  useLayoutEffect(() => {
    zoomRef.current = pixelsPerSecond;
    const scroller = scrollRef.current;
    if (scroller && pendingScrollRef.current !== null) {
      scroller.scrollLeft = pendingScrollRef.current;
      pendingScrollRef.current = null;
    }
    placePlayhead(currentPlayerFrame());
  }, [pixelsPerSecond, visible, placePlayhead]);

  useEffect(() => {
    localStorage.setItem(COLLAPSED_KEY, String(collapsed));
  }, [collapsed]);

  const zoomTo = useCallback((next: number, anchorX?: number) => {
    const scroller = scrollRef.current;
    const from = zoomRef.current;
    const to = clampZoom(next);
    if (!scroller || to === from) return;
    const scrollLeft = pendingScrollRef.current ?? scroller.scrollLeft;
    const playheadX = INSET + frameToX(currentPlayerFrame(), from) - scrollLeft;
    const anchor =
      anchorX ??
      (playheadX >= 0 && playheadX <= scroller.clientWidth
        ? playheadX
        : scroller.clientWidth / 2);
    pendingScrollRef.current = zoomScrollLeft(
      anchor - INSET,
      scrollLeft,
      from,
      to
    );
    zoomRef.current = to;
    setPixelsPerSecond(to);
  }, []);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const anchor = event.clientX - scroller.getBoundingClientRect().left;
        zoomTo(zoomRef.current * Math.exp(-event.deltaY * 0.002), anchor);
      } else if (
        Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
        scroller.scrollWidth > scroller.clientWidth
      ) {
        event.preventDefault();
        scroller.scrollLeft += event.deltaY;
      }
    };
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => scroller.removeEventListener("wheel", onWheel);
  }, [visible, zoomTo]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || !currentSlideId || playingRef.current) return;
    let startFrame = 0;
    let duration = 0;
    for (const slide of useGalleryStore.getState().slides) {
      if (slide.id === currentSlideId) {
        duration = slide.duration;
        break;
      }
      startFrame += slide.duration;
    }
    const left = INSET + frameToX(startFrame, zoomRef.current);
    const right = left + frameToX(duration, zoomRef.current);
    if (left < scroller.scrollLeft) {
      scroller.scrollLeft = Math.max(0, left - INSET);
    } else if (right > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = Math.min(
        left - INSET,
        right - scroller.clientWidth + INSET
      );
    }
  }, [currentSlideId]);

  const scrubTo = (clientX: number) => {
    if (totalFrames === 0) return;
    const x = timelineX(contentRef.current, clientX);
    const frame = Math.round(xToFrame(x, zoomRef.current));
    seekPlayer(Math.min(totalFrames - 1, Math.max(0, frame)));
  };

  const handleScrubStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    scrubTo(event.clientX);
  };

  const handleScrubMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      scrubTo(event.clientX);
    }
  };

  const handleSelect = useCallback(
    (slideId: string, event: React.MouseEvent) => {
      const state = useGalleryStore.getState();
      if (event.shiftKey) {
        state.selectSlideRange(slideId);
      } else if (event.metaKey || event.ctrlKey) {
        state.selectSlide(slideId, true);
      } else {
        state.selectSlide(slideId, false);
        let startFrame = 0;
        for (const slide of state.slides) {
          if (slide.id === slideId) break;
          startFrame += slide.duration;
        }
        seekPlayer(startFrame);
      }
    },
    []
  );

  const handleResizeStart = useCallback(
    (slideId: string, event: ReactPointerEvent) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      event.preventDefault();
      const handle = event.currentTarget as HTMLElement;
      const state = useGalleryStore.getState();
      const index = state.slides.findIndex((slide) => slide.id === slideId);
      if (index === -1) return;
      const startFrame = state.slides
        .slice(0, index)
        .reduce((sum, slide) => sum + slide.duration, 0);
      const snapTargets = state.audioTracks
        .flatMap(timelineBeats)
        .sort((a, b) => a - b);

      handle.setPointerCapture(event.pointerId);
      beginPointerGesture("Change slide length");

      const onMove = (move: PointerEvent) => {
        const x = timelineX(contentRef.current, move.clientX);
        const seconds = xToFrame(x, zoomRef.current) / BASE_FPS;
        const end = move.altKey
          ? seconds
          : snapSeconds(seconds, snapTargets, BEAT_SNAP_TOLERANCE);
        const duration = resizedDuration(startFrame, end * BASE_FPS);
        const current = useGalleryStore.getState();
        const slide = current.slides.find((s) => s.id === slideId);
        if (!slide) return;
        if (clipSlideDuration(slide, current.photos) !== null) {
          const trimEnd = clipTrimEndForDuration(
            current.photos[slide.photoIds[0]],
            slide.slotCrops?.[0],
            duration
          );
          if (trimEnd !== slide.slotCrops?.[0]?.trimEnd) {
            current.updateSlotCrop(slideId, 0, { trimEnd });
          }
        } else if (duration !== slide.duration) {
          current.updateSlide(slideId, { duration });
        }
      };
      const onEnd = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onEnd);
        handle.removeEventListener("pointercancel", onEnd);
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onEnd);
      handle.addEventListener("pointercancel", onEnd);
    },
    []
  );

  if (slides.length === 0 && audioTracks.length === 0) return null;

  return (
    <div className="bg-background mt-4 shrink-0 rounded-lg border">
      <div className="flex items-center gap-2 border-b px-2 py-1">
        <Button
          aria-expanded={!collapsed}
          className="h-7 px-1.5"
          onClick={() => setCollapsed((value) => !value)}
          size="sm"
          variant="ghost"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
          <span className="text-xs font-semibold">Track</span>
        </Button>
        {!collapsed && (
          <>
            <span className="text-muted-foreground text-xs">
              {beats.length > 0
                ? "Lengths snap to beats"
                : "Lengths snap to 0.5 s"}{" "}
              · hold Alt for free length
            </span>
            <div className="ml-auto flex items-center gap-1">
              <Button
                aria-label="Zoom out"
                className="h-7 w-7"
                onClick={() => zoomTo(zoomRef.current / ZOOM_STEP)}
                size="icon"
                title="Zoom out (⌘ scroll)"
                variant="ghost"
              >
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button
                aria-label="Zoom in"
                className="h-7 w-7"
                onClick={() => zoomTo(zoomRef.current * ZOOM_STEP)}
                size="icon"
                title="Zoom in (⌘ scroll)"
                variant="ghost"
              >
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button
                aria-label="Fit to view"
                className="h-7 w-7"
                onClick={() => {
                  const width =
                    (scrollRef.current?.clientWidth ?? 0) - 2 * INSET;
                  pendingScrollRef.current = 0;
                  setPixelsPerSecond(fitZoom(contentSeconds, width));
                }}
                size="icon"
                title="Fit to view"
                variant="ghost"
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
            </div>
          </>
        )}
      </div>

      {!collapsed && (
        <div className="overflow-x-auto overflow-y-hidden" ref={scrollRef}>
          <div
            className="relative select-none"
            onPointerDown={handleScrubStart}
            onPointerMove={handleScrubMove}
            ref={contentRef}
            style={{ width: contentWidth }}
          >
            <TrackRuler
              height={RULER_HEIGHT}
              inset={INSET}
              pixelsPerSecond={pixelsPerSecond}
              totalSeconds={contentSeconds}
            />
            <div className="relative" style={{ height: SLIDE_LANE_HEIGHT }}>
              {slides.map((slide, index) => (
                <SlideBlock
                  aspect={aspect}
                  backgroundColor={settings.backgroundColor}
                  captionColor={settings.captionStyle.color}
                  height={SLIDE_LANE_HEIGHT}
                  index={index}
                  isClip={clipSlideDuration(slide, photos) !== null}
                  isCurrent={slide.id === currentSlideId}
                  isSelected={selectedSlideIds.has(slide.id)}
                  key={slide.id}
                  left={
                    INSET + frameToX(layout[index].startFrame, pixelsPerSecond)
                  }
                  onResizeStart={handleResizeStart}
                  onSelect={handleSelect}
                  photos={photos}
                  pixelsPerSecond={pixelsPerSecond}
                  slide={slide}
                  transitionFrames={layout[index].transitionFrames}
                />
              ))}
            </div>
            {audioTracks.map((track) => (
              <MusicLane
                height={MUSIC_LANE_HEIGHT}
                inset={INSET}
                key={track.id}
                pixelsPerSecond={pixelsPerSecond}
                track={track}
              />
            ))}
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 bottom-0 left-0 z-20 w-px bg-red-500"
              ref={playheadRef}
            >
              <div className="absolute -top-px -left-1 h-2 w-2 rotate-45 bg-red-500" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function timelineX(content: HTMLElement | null, clientX: number): number {
  return clientX - (content?.getBoundingClientRect().left ?? 0) - INSET;
}
