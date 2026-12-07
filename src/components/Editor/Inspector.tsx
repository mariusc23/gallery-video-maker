import {
  Keyboard,
  MousePointerClick,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { useEffect, useRef } from "react";

import { INSPECTOR_WIDTH } from "@/app/panelSizes";
import { openShortcuts } from "@/app/shortcutList";
import { useMediaQuery } from "@/app/useMediaQuery";
import {
  resizePane,
  setNarrowInspectorOpen,
  toggleInspector,
  useWorkspace,
  WIDE_WORKSPACE_QUERY,
} from "@/app/workspace";
import { Panel, PanelHeaderEnd } from "@/components/Layout/Panel";
import { ResizeHandle } from "@/components/Layout/ResizeHandle";
import { Button } from "@/components/ui/button";
import { useGalleryStore } from "@/store/useGalleryStore";

import { BatchInspector } from "./BatchInspector";
import { SlideInspector } from "./SlideInspector";

export function Inspector() {
  const currentSlide = useGalleryStore((state) =>
    state.slides.find((slide) => slide.id === state.currentSlideId)
  );
  const selectionSize = useGalleryStore((state) => state.selectedSlideIds.size);
  const width = useWorkspace((state) => state.inspectorWidth);
  const isOpen = useIsInspectorOpen();
  const asideRef = useRef<HTMLElement>(null);
  const currentSlideId = currentSlide?.id ?? null;

  useEffect(() => {
    setNarrowInspectorOpen(currentSlideId !== null || selectionSize > 1);
  }, [currentSlideId, selectionSize]);

  if (!isOpen) {
    return (
      <div className="bg-panel flex shrink-0 flex-col items-center border-l px-1 py-2">
        <Button
          aria-expanded={false}
          aria-label="Show inspector"
          onClick={toggleInspector}
          size="icon-sm"
          title="Show inspector"
          variant="ghost"
        >
          <PanelRightOpen />
        </Button>
      </div>
    );
  }

  return (
    <>
      <ResizeHandle
        label="Resize inspector"
        limits={INSPECTOR_WIDTH}
        onResize={(size) => resizePane("inspectorWidth", size)}
        orientation="vertical"
        pane={asideRef}
        side="after"
        size={width}
      />
      <aside
        aria-label="Inspector"
        className="bg-panel flex min-w-70 shrink flex-col border-l"
        ref={asideRef}
        style={{ width }}
      >
        <PanelHeaderEnd
          content={
            <Button
              aria-expanded
              aria-label="Hide inspector"
              onClick={toggleInspector}
              size="icon-sm"
              title="Hide inspector"
              variant="ghost"
            >
              <PanelRightClose />
            </Button>
          }
        >
          {selectionSize > 1 ? (
            <BatchInspector />
          ) : currentSlide ? (
            <SlideInspector key={currentSlide.id} slide={currentSlide} />
          ) : (
            <NothingSelected />
          )}
        </PanelHeaderEnd>
      </aside>
    </>
  );
}

function NothingSelected() {
  const hasSlides = useGalleryStore((state) => state.slides.length > 0);

  return (
    <Panel subtitle="Nothing selected" title="Slide">
      <div className="flex flex-col items-center px-6 pt-10 pb-6 text-center">
        <span className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full">
          <MousePointerClick className="size-5" />
        </span>
        <p className="mt-3 text-sm font-medium">
          {hasSlides ? "Select a slide to edit it" : "No slides yet"}
        </p>
        <p className="text-muted-foreground mt-1 text-xs">
          {hasSlides
            ? "Click a slide in the timeline. Its layout, media, caption and timing show here."
            : "Slides you create show up in the timeline below."}
        </p>
      </div>
      <div className="flex justify-center">
        <Button onClick={openShortcuts} size="sm" variant="ghost">
          <Keyboard />
          Keyboard shortcuts
          <kbd className="bg-muted rounded border px-1.5 font-sans text-[11px]">
            ?
          </kbd>
        </Button>
      </div>
    </Panel>
  );
}

function useIsInspectorOpen() {
  const isWide = useMediaQuery(WIDE_WORKSPACE_QUERY);
  return useWorkspace((state) =>
    isWide ? !state.inspectorCollapsed : state.isNarrowInspectorOpen
  );
}
