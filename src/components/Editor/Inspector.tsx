import { MousePointerClick } from "lucide-react";

import { MOD_KEY } from "@/app/keys";
import { Panel } from "@/components/Layout/Panel";
import { useGalleryStore } from "@/store/useGalleryStore";

import { BatchInspector } from "./BatchInspector";
import { SlideInspector } from "./SlideInspector";

const SHORTCUTS: [string, string][] = [
  ["Space", "Play or pause"],
  ["← →", "Previous or next slide"],
  ["Shift-click", "Select a range"],
  [`${MOD_KEY}A`, "Select all slides"],
  ["Delete", "Delete selected slides"],
  [`${MOD_KEY}Z`, "Undo"],
  ["Esc", "Clear the selection"],
];

export function Inspector() {
  const currentSlide = useGalleryStore((state) =>
    state.slides.find((slide) => slide.id === state.currentSlideId)
  );
  const selectionSize = useGalleryStore((state) => state.selectedSlideIds.size);

  return (
    <aside
      aria-label="Inspector"
      className="bg-panel flex w-80 shrink-0 flex-col border-l"
    >
      {selectionSize > 1 ? (
        <BatchInspector />
      ) : currentSlide ? (
        <SlideInspector key={currentSlide.id} slide={currentSlide} />
      ) : (
        <NothingSelected />
      )}
    </aside>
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
      <div className="mx-4 rounded-lg border">
        <h3 className="text-muted-foreground border-b px-3 py-2 text-[11px] font-semibold tracking-wider uppercase">
          Keyboard
        </h3>
        <dl className="divide-y text-xs">
          {SHORTCUTS.map(([keys, action]) => (
            <div
              className="flex items-center justify-between gap-3 px-3 py-1.5"
              key={action}
            >
              <dt className="text-muted-foreground">{action}</dt>
              <dd>
                <kbd className="bg-muted rounded border px-1.5 py-0.5 font-sans text-[11px]">
                  {keys}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Panel>
  );
}
