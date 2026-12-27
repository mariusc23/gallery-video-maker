import { Button } from "@mariusc23/react/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@mariusc23/react/empty";
import { IconButton } from "@mariusc23/react/icon-button";
import { Kbd } from "@mariusc23/react/kbd";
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
      <div className="bg-card flex shrink-0 flex-col items-center border-l px-1 py-2">
        <IconButton
          aria-expanded={false}
          label="Show inspector"
          onClick={toggleInspector}
        >
          <PanelRightOpen />
        </IconButton>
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
        className="bg-card flex min-w-70 shrink flex-col border-l"
        ref={asideRef}
        style={{ width }}
      >
        <PanelHeaderEnd
          content={
            <IconButton
              aria-expanded
              label="Hide inspector"
              onClick={toggleInspector}
            >
              <PanelRightClose />
            </IconButton>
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
      <Empty className="md:p-6">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MousePointerClick />
          </EmptyMedia>
          <EmptyTitle>
            {hasSlides ? "Select a slide to edit it" : "No slides yet"}
          </EmptyTitle>
          <EmptyDescription>
            {hasSlides
              ? "Click a slide in the timeline. Its layout, media, caption and timing show here."
              : "Slides you create show up in the timeline below."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={openShortcuts} size="sm" variant="ghost">
            <Keyboard />
            Keyboard shortcuts
            <Kbd>?</Kbd>
          </Button>
        </EmptyContent>
      </Empty>
    </Panel>
  );
}

function useIsInspectorOpen() {
  const isWide = useMediaQuery(WIDE_WORKSPACE_QUERY);
  return useWorkspace((state) =>
    isWide ? !state.inspectorCollapsed : state.isNarrowInspectorOpen
  );
}
