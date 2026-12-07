import { X } from "lucide-react";

import type { Slide, SlideCaption } from "@/types";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isTitleSlide } from "@/data/layouts";
import { recordChange } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

import { CaptionPositionPicker } from "./CaptionPositionPicker";
import { ColorField } from "./ColorField";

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
        <Label className="text-xs" htmlFor={`caption-${slide.id}`}>
          Text
        </Label>
        {caption && !isTitle && (
          <Button
            className="text-muted-foreground -my-1 h-6 px-2 text-xs"
            onClick={removeCaption}
            size="sm"
            variant="ghost"
          >
            <X className="mr-1 h-3 w-3" />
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
        <div aria-label="Caption size" className="flex gap-2" role="group">
          {(["caption", "title"] as const).map((emphasis) => (
            <Button
              aria-pressed={(caption.emphasis ?? "caption") === emphasis}
              className="h-7 flex-1 text-xs"
              key={emphasis}
              onClick={() =>
                editCaption("Change caption size", {
                  emphasis: emphasis === "title" ? "title" : undefined,
                })
              }
              size="sm"
              variant={
                (caption.emphasis ?? "caption") === emphasis
                  ? "default"
                  : "outline"
              }
            >
              {emphasis === "title" ? "Title size" : "Caption size"}
            </Button>
          ))}
        </div>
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
              className="h-7 px-2 text-xs"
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
