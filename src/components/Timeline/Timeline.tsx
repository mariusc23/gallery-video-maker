import type { PointerEvent as ReactPointerEvent } from "react";

import { Film, Maximize2, Music, Type, ZoomIn, ZoomOut } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { ALT_KEY, MOD_KEY } from "@/app/keys";
import {
  addTitleSlide,
  deleteSlidesWithToast,
  duplicateSelectedSlides,
} from "@/app/slideActions";
import { focusSlide, slideStartFrame } from "@/app/slideNavigation";
import { timelineBeats } from "@/audio/beats";
import {
  currentPlayerFrame,
  seekPlayer,
  subscribePlayerFrame,
} from "@/components/Preview/playerBridge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { frameAspect } from "@/data/layouts";
import { slideFrameLayout, slideRangeInFrames } from "@/export/exportTimeline";
import { cn } from "@/lib/utils";
import { beginPointerGesture, recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { BASE_FPS, clipSlideDuration, isVideo } from "@/utils/clipTiming";

import { MusicLane } from "./Track/MusicLane";
import { SlideBlock } from "./Track/SlideBlock";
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
} from "./Track/trackGeometry";
import { TrackRuler } from "./Track/TrackRuler";
import { Transport } from "./Transport";
import { useLaneDrop } from "./useLaneDrop";

const INSET = 12;
const RULER_HEIGHT = 24;
const SLIDE_LANE_HEIGHT = 68;
const MUSIC_LANE_HEIGHT = 40;
const BEAT_SNAP_TOLERANCE = 1;
const ZOOM_STEP = 1.5;
const VIEW_CHUNK = 512;

export function Timeline() {
  const slides = useGalleryStore((state) => state.slides);
  const photos = useGalleryStore((state) => state.photos);
  const audioTracks = useGalleryStore((state) => state.audioTracks);
  const settings = useGalleryStore((state) => state.settings);
  const currentSlideId = useGalleryStore((state) => state.currentSlideId);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const isPlaying = useGalleryStore((state) => state.isPlaying);

  const [pixelsPerSecond, setPixelsPerSecond] = useState(40);
  const [view, setView] = useState({ left: 0, width: 0 });
  const [dragSourceId, setDragSourceId] = useState<null | string>(null);
  const [menuSlideId, setMenuSlideId] = useState<null | string>(null);
  const [resizeReadout, setResizeReadout] = useState<null | {
    onBeat: boolean;
    seconds: number;
    x: number;
  }>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(pixelsPerSecond);
  const playingRef = useRef(isPlaying);
  const pendingScrollRef = useRef<null | number>(null);
  const isResizingRef = useRef(false);

  const layout = useMemo(() => slideFrameLayout(slides, BASE_FPS), [slides]);
  const totalFrames = slides.reduce((sum, slide) => sum + slide.duration, 0);
  const hasBeats = useMemo(
    () => audioTracks.some((track) => timelineBeats(track).length > 0),
    [audioTracks]
  );
  const contentSeconds = Math.max(
    totalFrames / BASE_FPS,
    ...audioTracks.map((track) => audioTrackSpan(track).end)
  );
  const contentWidth = INSET * 2 + contentSeconds * pixelsPerSecond + 240;
  const aspect = frameAspect(settings.aspectRatio);
  const isEmpty = slides.length === 0 && audioTracks.length === 0;

  const pointerToX = useCallback(
    (clientX: number) => timelineX(contentRef.current, clientX),
    []
  );
  const laneDrop = useLaneDrop({
    layout,
    pixelsPerSecond,
    pointerToX,
    slides,
  });
  const { startSlideDrag } = laneDrop;

  const syncView = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const left = Math.floor(scroller.scrollLeft / VIEW_CHUNK) * VIEW_CHUNK;
    const width = Math.ceil(scroller.clientWidth / VIEW_CHUNK) * VIEW_CHUNK;
    setView((current) =>
      current.left === left && current.width === width
        ? current
        : { left, width }
    );
  }, []);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(syncView);
    observer.observe(scroller);
    scroller.addEventListener("scroll", syncView, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", syncView);
    };
  }, [syncView]);

  const shownLeft = view.left - VIEW_CHUNK;
  const shownRight = view.left + view.width + 2 * VIEW_CHUNK;
  const shownRange = slideRangeInFrames(
    layout,
    xToFrame(shownLeft - INSET, pixelsPerSecond),
    xToFrame(shownRight - INSET, pixelsPerSecond)
  );
  const shownIndexes = rangeIndexes(shownRange.start, shownRange.end);
  const dragSourceIndex =
    laneDrop.isDraggingSlides && dragSourceId
      ? slides.findIndex((slide) => slide.id === dragSourceId)
      : -1;
  if (
    dragSourceIndex !== -1 &&
    (dragSourceIndex < shownRange.start || dragSourceIndex >= shownRange.end)
  ) {
    shownIndexes.push(dragSourceIndex);
  }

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
    syncView();
    placePlayhead(currentPlayerFrame());
  }, [pixelsPerSecond, isEmpty, placePlayhead, syncView]);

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

  const zoomToFit = () => {
    const width = (scrollRef.current?.clientWidth ?? 0) - 2 * INSET;
    pendingScrollRef.current = 0;
    setPixelsPerSecond(fitZoom(contentSeconds, width));
  };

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
  }, [zoomTo]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || !currentSlideId || playingRef.current) return;
    const { slides: current } = useGalleryStore.getState();
    const slide = current.find((s) => s.id === currentSlideId);
    if (!slide) return;
    const left =
      INSET +
      frameToX(slideStartFrame(current, currentSlideId), zoomRef.current);
    const right = left + frameToX(slide.duration, zoomRef.current);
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
    const frame = Math.round(xToFrame(pointerToX(clientX), zoomRef.current));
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
        focusSlide(slideId);
      }
    },
    []
  );

  const handleDragStart = useCallback(
    (slideId: string, event: React.DragEvent) => {
      if (isResizingRef.current) {
        event.preventDefault();
        return;
      }
      const state = useGalleryStore.getState();
      if (!state.selectedSlideIds.has(slideId))
        state.selectSlide(slideId, false);
      setDragSourceId(slideId);
      startSlideDrag(event);
    },
    [startSlideDrag]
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
      const startFrame = slideStartFrame(state.slides, slideId);
      const snapTargets = state.audioTracks
        .flatMap(timelineBeats)
        .sort((a, b) => a - b);

      isResizingRef.current = true;
      handle.setPointerCapture(event.pointerId);
      beginPointerGesture("Change slide length");

      const onMove = (move: PointerEvent) => {
        const seconds =
          xToFrame(pointerToX(move.clientX), zoomRef.current) / BASE_FPS;
        const end = move.altKey
          ? seconds
          : snapSeconds(seconds, snapTargets, BEAT_SNAP_TOLERANCE);
        const duration = resizedDuration(startFrame, end * BASE_FPS);
        setResizeReadout({
          onBeat: !move.altKey && snapTargets.includes(end),
          seconds: duration / BASE_FPS,
          x: INSET + frameToX(startFrame + duration, zoomRef.current),
        });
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
        isResizingRef.current = false;
        setResizeReadout(null);
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onEnd);
        handle.removeEventListener("pointercancel", onEnd);
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onEnd);
      handle.addEventListener("pointercancel", onEnd);
    },
    [pointerToX]
  );

  const handleAddTitle = () => addTitleSlide(currentSlideId);

  const handleContextMenu = (event: React.MouseEvent) => {
    const block = (event.target as Element).closest<HTMLElement>(
      "[data-slide-id]"
    );
    const slideId = block?.dataset.slideId ?? null;
    setMenuSlideId(slideId);
    const state = useGalleryStore.getState();
    if (slideId && !state.selectedSlideIds.has(slideId)) {
      state.selectSlide(slideId, false);
    }
  };

  const menuSlide = slides.find((slide) => slide.id === menuSlideId);
  const menuSlideHasVideo =
    menuSlide?.photoIds.some((id) => isVideo(photos[id])) ?? false;

  const markerX =
    laneDrop.gap === null
      ? null
      : INSET +
        frameToX(
          layout[laneDrop.gap]?.startFrame ?? totalFrames,
          pixelsPerSecond
        );

  return (
    <section
      aria-label="Timeline"
      className="bg-panel flex min-h-0 flex-1 flex-col border-t"
    >
      <div className="flex h-11 items-center gap-2 border-b px-2">
        <Transport totalFrames={totalFrames} />
        <div className="bg-border mx-1 h-5 w-px" />
        <Button
          onClick={handleAddTitle}
          size="sm"
          title={
            currentSlideId
              ? "Add a title slide after the current slide"
              : "Add a title slide at the end"
          }
          variant="ghost"
        >
          <Type />
          Title
        </Button>
        <span className="text-muted-foreground ml-auto hidden truncate text-xs lg:block">
          {slides.length > 0 &&
            `Drag to reorder · drag an edge to change length, snaps to ${
              hasBeats ? "beats" : "0.5 s"
            } (${ALT_KEY} for free) · ${MOD_KEY}scroll to zoom`}
        </span>
        <div className="ml-auto flex items-center lg:ml-2">
          <Button
            aria-label="Zoom out"
            disabled={isEmpty}
            onClick={() => zoomTo(zoomRef.current / ZOOM_STEP)}
            size="icon-sm"
            title={`Zoom out (${MOD_KEY}scroll)`}
            variant="ghost"
          >
            <ZoomOut />
          </Button>
          <Button
            aria-label="Zoom in"
            disabled={isEmpty}
            onClick={() => zoomTo(zoomRef.current * ZOOM_STEP)}
            size="icon-sm"
            title={`Zoom in (${MOD_KEY}scroll)`}
            variant="ghost"
          >
            <ZoomIn />
          </Button>
          <Button
            aria-label="Fit to view"
            disabled={isEmpty}
            onClick={zoomToFit}
            size="icon-sm"
            title="Fit to view"
            variant="ghost"
          >
            <Maximize2 />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-y-auto">
        <div className="bg-background/50 text-muted-foreground w-10 shrink-0 border-r">
          <div className="border-b" style={{ height: RULER_HEIGHT }} />
          <LaneHeader height={SLIDE_LANE_HEIGHT} icon={Film} label="Slides" />
          {audioTracks.map((track) => (
            <LaneHeader
              bordered
              height={MUSIC_LANE_HEIGHT}
              icon={Music}
              key={track.id}
              label={track.name}
            />
          ))}
        </div>

        <div
          className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
          ref={scrollRef}
        >
          <div
            className="relative select-none"
            onPointerDown={handleScrubStart}
            onPointerMove={handleScrubMove}
            ref={contentRef}
            style={{ minWidth: "100%", width: contentWidth }}
          >
            <TrackRuler
              height={RULER_HEIGHT}
              inset={INSET}
              pixelsPerSecond={pixelsPerSecond}
              shownLeft={shownLeft}
              shownRight={shownRight}
              totalSeconds={contentSeconds}
            />
            <ContextMenu>
              <ContextMenuTrigger asChild onContextMenu={handleContextMenu}>
                <div
                  aria-label="Slides"
                  aria-multiselectable
                  className="relative"
                  onDragLeave={laneDrop.onDragLeave}
                  onDragOver={laneDrop.onDragOver}
                  onDrop={laneDrop.onDrop}
                  role="listbox"
                  style={{ height: SLIDE_LANE_HEIGHT }}
                >
                  {slides.length === 0 && (
                    <div
                      className="border-muted-foreground/25 text-muted-foreground absolute inset-y-2 flex items-center rounded-md border-2 border-dashed px-4 text-xs"
                      style={{ left: INSET, right: INSET }}
                    >
                      Slides appear here. Drag media from the library, or select
                      it and click Create slides.
                    </div>
                  )}
                  {shownIndexes.map((index) => {
                    const slide = slides[index];
                    return (
                      <SlideBlock
                        aspect={aspect}
                        backgroundColor={settings.backgroundColor}
                        captionColor={settings.captionStyle.color}
                        dropSlotIndex={
                          laneDrop.slotTarget?.slideId === slide.id
                            ? laneDrop.slotTarget.slotIndex
                            : null
                        }
                        height={SLIDE_LANE_HEIGHT}
                        index={index}
                        isClip={clipSlideDuration(slide, photos) !== null}
                        isCurrent={slide.id === currentSlideId}
                        isDragging={
                          laneDrop.isDraggingSlides &&
                          selectedSlideIds.has(slide.id)
                        }
                        isSelected={selectedSlideIds.has(slide.id)}
                        key={slide.id}
                        left={
                          INSET +
                          frameToX(layout[index].startFrame, pixelsPerSecond)
                        }
                        onDragEnd={laneDrop.endSlideDrag}
                        onDragStart={handleDragStart}
                        onResizeStart={handleResizeStart}
                        onSelect={handleSelect}
                        photos={photos}
                        pixelsPerSecond={pixelsPerSecond}
                        slide={slide}
                        slideCount={slides.length}
                        transitionFrames={layout[index].transitionFrames}
                      />
                    );
                  })}
                  {markerX !== null && (
                    <div
                      aria-hidden
                      className="bg-primary pointer-events-none absolute inset-y-0.5 z-30 w-0.5 -translate-x-1/2 rounded-full shadow-[0_0_0_2px_var(--panel)]"
                      style={{ left: markerX }}
                    />
                  )}
                </div>
              </ContextMenuTrigger>
              {/* React events from a portal still go up the React tree. Stop
                  them here, so the timeline does not scrub or take keys. */}
              <ContextMenuContent
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
              >
                {menuSlide ? (
                  <>
                    <ContextMenuItem onSelect={duplicateSelectedSlides}>
                      Duplicate
                      <ContextMenuShortcut>{MOD_KEY}D</ContextMenuShortcut>
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={() => addTitleSlide(menuSlide.id, "before")}
                    >
                      Add title before
                    </ContextMenuItem>
                    <ContextMenuItem
                      onSelect={() => addTitleSlide(menuSlide.id, "after")}
                    >
                      Add title after
                    </ContextMenuItem>
                    {menuSlide.layoutId !== "title" && !menuSlideHasVideo && (
                      <ContextMenuItem
                        onSelect={() =>
                          recordChange(
                            menuSlide.blurred
                              ? "Show photos sharp"
                              : "Blur photos",
                            () =>
                              useGalleryStore
                                .getState()
                                .updateSlide(menuSlide.id, {
                                  blurred: menuSlide.blurred ? undefined : true,
                                })
                          )
                        }
                      >
                        {menuSlide.blurred
                          ? "Show photos sharp"
                          : "Blur photos"}
                      </ContextMenuItem>
                    )}
                    <ContextMenuSeparator />
                    <ContextMenuItem
                      onSelect={() =>
                        deleteSlidesWithToast([
                          ...useGalleryStore.getState().selectedSlideIds,
                        ])
                      }
                      variant="destructive"
                    >
                      {selectedSlideIds.size > 1
                        ? `Delete ${selectedSlideIds.size} slides`
                        : "Delete"}
                      <ContextMenuShortcut>Del</ContextMenuShortcut>
                    </ContextMenuItem>
                  </>
                ) : (
                  <ContextMenuItem onSelect={() => addTitleSlide(null)}>
                    Add title at the end
                  </ContextMenuItem>
                )}
              </ContextMenuContent>
            </ContextMenu>
            {resizeReadout && (
              <>
                {resizeReadout.onBeat && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute top-0 bottom-0 z-30 w-px border-l border-dashed border-amber-500"
                    style={{ left: resizeReadout.x }}
                  />
                )}
                <div
                  aria-live="polite"
                  className="bg-foreground text-background pointer-events-none absolute top-0.5 z-40 -translate-x-1/2 rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap tabular-nums shadow"
                  style={{ left: resizeReadout.x }}
                >
                  {resizeReadout.seconds.toFixed(1)} s
                  {resizeReadout.onBeat && " · on beat"}
                </div>
              </>
            )}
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
              className={cn(
                "bg-playhead pointer-events-none absolute top-0 bottom-0 left-0 z-20 w-px will-change-transform",
                slides.length === 0 && "hidden"
              )}
              ref={playheadRef}
            >
              <div className="bg-playhead absolute -top-px -left-[5px] h-2.5 w-[11px] rounded-b-[3px]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LaneHeader({
  bordered,
  height,
  icon: Icon,
  label,
}: {
  bordered?: boolean;
  height: number;
  icon: typeof Film;
  label: string;
}) {
  return (
    <div
      className={cn("flex items-center justify-center", bordered && "border-t")}
      style={{ height }}
      title={label}
    >
      <Icon aria-label={label} className="size-3.5" />
    </div>
  );
}

function rangeIndexes(start: number, end: number): number[] {
  return Array.from({ length: end - start }, (_, offset) => start + offset);
}

function timelineX(content: HTMLElement | null, clientX: number): number {
  return clientX - (content?.getBoundingClientRect().left ?? 0) - INSET;
}
