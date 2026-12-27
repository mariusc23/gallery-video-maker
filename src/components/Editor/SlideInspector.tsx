import { IconButton } from "@mariusc23/react/icon-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { Slider } from "@mariusc23/react/slider";
import { Trash2 } from "lucide-react";

import type { Slide } from "@/types";

import { deleteSlidesWithToast } from "@/app/slideActions";
import { CaptionEditor } from "@/components/Captions/CaptionEditor";
import {
  Field,
  FieldGroup,
  Hint,
  Panel,
  PanelSection,
  SwitchField,
} from "@/components/Layout/Panel";
import {
  COLLAGE_LAYOUTS,
  frameAspect,
  isTitleSlide,
  layoutsForAspect,
} from "@/data/layouts";
import { beginPointerGesture, recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { clipSlideDuration, isVideo } from "@/utils/clipTiming";

import { LayoutPicker } from "./LayoutPicker";
import { SlideMediaSlots } from "./SlideMediaSlots";
import { TRANSITION_TYPES } from "./transitions";

export function SlideInspector({ slide }: { slide: Slide }) {
  const slideIndex = useGalleryStore((state) =>
    state.slides.findIndex((s) => s.id === slide.id)
  );
  const slideCount = useGalleryStore((state) => state.slides.length);
  const photos = useGalleryStore((state) => state.photos);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const updateSlide = useGalleryStore((state) => state.updateSlide);

  const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);
  const isTitle = isTitleSlide(slide);
  const suitableLayouts = layoutsForAspect(aspectRatio);
  const isUnsuitable = !!layout && !suitableLayouts.includes(layout);
  const seconds = slide.duration / 30;
  const clipDuration = clipSlideDuration(slide, photos);
  const hasVideo = slide.photoIds.some((id) => isVideo(photos[id]));

  const changeLayout = (layoutId: string) => {
    const next = COLLAGE_LAYOUTS.find((l) => l.id === layoutId);
    if (!next || layoutId === slide.layoutId) return;
    const photoIds = slide.photoIds.slice(0, next.photoCount);
    while (photoIds.length < next.photoCount) photoIds.push("");
    recordChange("Change layout", () =>
      updateSlide(slide.id, { layoutId, photoIds })
    );
  };

  return (
    <Panel
      actions={
        <IconButton
          label="Delete slide"
          onClick={() => deleteSlidesWithToast([slide.id])}
          tooltip="Delete slide (Delete)"
        >
          <Trash2 />
        </IconButton>
      }
      subtitle={`${isTitle ? "Title" : (layout?.name ?? "Unknown layout")} · ${seconds.toFixed(1)} s`}
      title={`Slide ${slideIndex + 1} of ${slideCount}`}
    >
      {!isTitle && (
        <>
          <PanelSection title="Layout">
            <LayoutPicker
              aspect={frameAspect(aspectRatio)}
              layouts={
                isUnsuitable ? [layout, ...suitableLayouts] : suitableLayouts
              }
              onChange={changeLayout}
              value={slide.layoutId}
            />
            {isUnsuitable && (
              <Hint>The current layout does not suit this frame.</Hint>
            )}
          </PanelSection>
          <PanelSection title="Media">
            <SlideMediaSlots slide={slide} />
            <SwitchField
              checked={slide.blurred ?? false}
              disabled={hasVideo && !slide.blurred}
              hint={
                hasVideo
                  ? "Slides with a video cannot be blurred."
                  : "Blurred photos make a background for a title."
              }
              label="Blur photos"
              onChange={() =>
                recordChange(
                  slide.blurred ? "Show photos sharp" : "Blur photos",
                  () =>
                    updateSlide(slide.id, {
                      blurred: slide.blurred ? undefined : true,
                    })
                )
              }
            />
          </PanelSection>
        </>
      )}

      <PanelSection title={isTitle ? "Title" : "Caption"}>
        <CaptionEditor slide={slide} />
      </PanelSection>

      <PanelSection title="Timing">
        {clipDuration === null ? (
          <Slider
            formatValue={(value) => `${value.toFixed(1)} s`}
            label="Length"
            max={10}
            min={1}
            onPointerDownCapture={() => beginPointerGesture("Change duration")}
            onValueChange={(value) =>
              recordChange(
                "Change duration",
                () => updateSlide(slide.id, { duration: value * 30 }),
                { mergeKey: `duration:${slide.id}` }
              )
            }
            step={0.5}
            value={seconds}
          />
        ) : (
          <FieldGroup label="Length" value={`${seconds.toFixed(1)} s`}>
            <Hint>
              The slide plays the whole trimmed clip. Trim the clip to change
              its length.
            </Hint>
          </FieldGroup>
        )}
        <Field label="Transition to next">
          <Select
            items={TRANSITION_TYPES}
            onValueChange={(type) =>
              type &&
              recordChange("Change transition", () =>
                updateSlide(slide.id, {
                  transition: { ...slide.transition, type },
                })
              )
            }
            value={slide.transition.type}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRANSITION_TYPES.map((transition) => (
                <SelectItem key={transition.value} value={transition.value}>
                  {transition.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </PanelSection>
    </Panel>
  );
}
