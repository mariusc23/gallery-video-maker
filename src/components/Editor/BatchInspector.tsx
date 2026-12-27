import { Button } from "@mariusc23/react/button";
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

import { deleteSlidesWithToast } from "@/app/slideActions";
import { BatchCaptionControls } from "@/components/Captions/BatchCaptionControls";
import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import {
  Field,
  FieldGroup,
  Hint,
  Panel,
  PanelSection,
} from "@/components/Layout/Panel";
import { BatchMotionControls } from "@/components/Motion/BatchMotionControls";
import { frameAspect, layoutsForAspect } from "@/data/layouts";
import { beginPointerGesture, recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { clipSpeed, isVideo, storedSpeed } from "@/utils/clipTiming";

import { CLIP_SPEED_OPTIONS, speedLabel } from "./clipSpeedOptions";
import { LayoutPicker } from "./LayoutPicker";
import { TRANSITION_TYPES } from "./transitions";

export function BatchInspector() {
  const slides = useGalleryStore((state) => state.slides);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const batchUpdateSlides = useGalleryStore((state) => state.batchUpdateSlides);
  const batchChangeLayout = useGalleryStore((state) => state.batchChangeLayout);
  const clearSelection = useGalleryStore((state) => state.clearSelection);
  const photos = useGalleryStore((state) => state.photos);
  const updateSlotCrop = useGalleryStore((state) => state.updateSlotCrop);

  const selected = slides.filter((slide) => selectedSlideIds.has(slide.id));
  const ids = selected.map((slide) => slide.id);
  const layoutId = shared(selected.map((slide) => slide.layoutId));
  const duration = shared(selected.map((slide) => slide.duration));
  const transition = shared(selected.map((slide) => slide.transition.type));
  const clipSlots = selected.flatMap((slide) =>
    slide.photoIds.flatMap((photoId, slotIndex) =>
      isVideo(photos[photoId])
        ? [
            {
              slideId: slide.id,
              slotIndex,
              speed: clipSpeed(slide.slotCrops?.[slotIndex]?.speed),
            },
          ]
        : []
    )
  );
  const speed = shared(clipSlots.map((slot) => slot.speed));
  const totalSeconds =
    selected.reduce((sum, slide) => sum + slide.duration, 0) / 30;

  const setClipSpeed = (value: string) => {
    const next = Number(value);
    recordChange(`Set clip speed to ${speedLabel(next)}`, () => {
      for (const slot of clipSlots) {
        updateSlotCrop(slot.slideId, slot.slotIndex, {
          speed: storedSpeed(next),
        });
      }
    });
  };

  return (
    <Panel
      actions={
        <>
          <Button onClick={clearSelection} size="sm" variant="ghost">
            Deselect
          </Button>
          <IconButton
            label={`Delete ${selected.length} slides`}
            onClick={() => deleteSlidesWithToast(ids)}
            tooltip="Delete selected slides (Delete)"
          >
            <Trash2 />
          </IconButton>
        </>
      }
      subtitle={`${totalSeconds.toFixed(1)} s in total`}
      title={`${selected.length} slides selected`}
    >
      <PanelSection title="Layout">
        <LayoutPicker
          aspect={frameAspect(aspectRatio)}
          layouts={layoutsForAspect(aspectRatio)}
          onChange={(next) => batchChangeLayout(ids, next)}
          value={layoutId}
        />
        <Hint>
          Media is moved across the slides to fill every slot of the new layout.
        </Hint>
      </PanelSection>

      <PanelSection title="Timing">
        <Slider
          aria-label="Slide length"
          formatValue={(seconds) =>
            duration === null ? "Mixed" : `${seconds.toFixed(1)} s`
          }
          label="Length"
          max={10}
          min={1}
          onPointerDownCapture={() => beginPointerGesture("Change duration")}
          onValueChange={(seconds) =>
            batchUpdateSlides(ids, { duration: seconds * 30 })
          }
          step={0.5}
          value={(duration ?? selected[0]?.duration ?? 90) / 30}
        />
        <Field label="Transition to next">
          <Select
            items={TRANSITION_TYPES}
            onValueChange={(type) =>
              type &&
              batchUpdateSlides(ids, { transition: { duration: 15, type } })
            }
            value={transition}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Mixed" />
            </SelectTrigger>
            <SelectContent>
              {TRANSITION_TYPES.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {clipSlots.length > 0 && (
          <FieldGroup label="Clip speed">
            <OptionSwitch
              aria-label="Clip speed"
              onChange={setClipSpeed}
              options={CLIP_SPEED_OPTIONS}
              value={speed === null ? null : String(speed)}
            />
          </FieldGroup>
        )}
      </PanelSection>

      <PanelSection title="Captions and motion">
        <BatchCaptionControls />
        <BatchMotionControls />
      </PanelSection>
    </Panel>
  );
}

function shared<T>(values: T[]): null | T {
  return values.length > 0 && values.every((value) => value === values[0])
    ? values[0]
    : null;
}
