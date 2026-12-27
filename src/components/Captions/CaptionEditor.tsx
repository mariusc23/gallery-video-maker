import { Button } from "@mariusc23/react/button";
import { Input } from "@mariusc23/react/input";
import { Label } from "@mariusc23/react/label";
import { X } from "lucide-react";

import type { Slide, SlideCaption } from "@/types";

import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import { isTitleSlide } from "@/data/layouts";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import { CaptionPositionPicker } from "./CaptionPositionPicker";
import { ColorField } from "./ColorField";

const EMPHASES: {
  label: string;
  value: NonNullable<SlideCaption["emphasis"]>;
}[] = [
  { label: "Caption size", value: "caption" },
  { label: "Title size", value: "title" },
];

interface CaptionEditorProps {
  slide: Slide;
}

export function CaptionEditor({ slide }: CaptionEditorProps) {
  const updateSlide = useGalleryStore((state) => state.updateSlide);
  const projectBackground = useGalleryStore(
    (state) => state.settings.backgroundColor
  );
  const isTitle = isTitleSlide(slide);
  const caption = slide.caption;

  const editCaption = (
    label: string,
    updates: Partial<SlideCaption>,
    mergeKey?: string
  ) => {
    const base: SlideCaption = caption ?? {
      position: isTitle ? "center" : "bottom",
      text: "",
    };
    recordChange(
      label,
      () => updateSlide(slide.id, { caption: { ...base, ...updates } }),
      { mergeKey }
    );
  };

  const removeCaption = () => {
    recordChange("Remove caption", () =>
      updateSlide(slide.id, { caption: undefined })
    );
  };

  const setBackground = (backgroundColor: string | undefined) => {
    recordChange(
      "Change slide background",
      () => updateSlide(slide.id, { backgroundColor }),
      { mergeKey: `background:${slide.id}` }
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label htmlFor={`caption-${slide.id}`}>Text</Label>
        {caption && !isTitle && (
          <Button
            className="-my-1"
            onClick={removeCaption}
            size="xs"
            variant="ghost"
          >
            <X />
            Remove
          </Button>
        )}
      </div>
      <Input
        id={`caption-${slide.id}`}
        onChange={(e) =>
          editCaption(
            "Edit caption",
            { text: e.target.value },
            `caption-text:${slide.id}`
          )
        }
        placeholder={isTitle ? "Title text" : "Add a caption"}
        value={caption?.text ?? ""}
      />
      <Input
        aria-label="Subtitle"
        onChange={(e) =>
          editCaption(
            "Edit caption",
            { subtitle: e.target.value || undefined },
            `caption-subtitle:${slide.id}`
          )
        }
        placeholder="Subtitle (optional)"
        value={caption?.subtitle ?? ""}
      />
      {caption && !isTitle && (
        <OptionSwitch
          aria-label="Caption size"
          onChange={(emphasis) =>
            editCaption("Change caption size", {
              emphasis: emphasis === "title" ? "title" : undefined,
            })
          }
          options={EMPHASES}
          value={caption.emphasis ?? "caption"}
        />
      )}
      <CaptionPositionPicker
        onChange={(position) => editCaption("Move caption", { position })}
        value={caption?.position ?? null}
      />
      {isTitle && (
        <ColorField
          label="Background"
          onChange={setBackground}
          value={slide.backgroundColor ?? projectBackground}
        >
          {slide.backgroundColor && (
            <Button
              onClick={() => setBackground(undefined)}
              size="sm"
              variant="ghost"
            >
              Use project color
            </Button>
          )}
        </ColorField>
      )}
    </div>
  );
}
