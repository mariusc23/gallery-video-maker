import { Baseline } from "lucide-react";

import type { CaptionStyle } from "@/types";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { CAPTION_FONTS } from "@/data/captionFonts";
import { beginPointerGesture } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { resolveCaptionStyle } from "@/utils/drawCaption";

import { ColorField } from "./ColorField";

export function ProjectStyleDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" title="Background and caption style" variant="ghost">
          <Baseline className="mr-2 h-4 w-4" />
          Style
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Project style</DialogTitle>
          <DialogDescription>
            Background color and the look of captions and titles on every slide
          </DialogDescription>
        </DialogHeader>
        <ProjectStyleFields />
      </DialogContent>
    </Dialog>
  );
}

function ProjectStyleFields() {
  const settings = useGalleryStore((state) => state.settings);
  const updateSettings = useGalleryStore((state) => state.updateSettings);
  const style = resolveCaptionStyle(settings.captionStyle);
  const isCustomFont = !CAPTION_FONTS.some(
    (font) => font.family === style.fontFamily
  );

  const updateStyle = (updates: Partial<CaptionStyle>) =>
    updateSettings({ captionStyle: { ...style, ...updates } });

  return (
    <div className="space-y-5">
      <ColorField
        label="Background"
        onChange={(backgroundColor) => updateSettings({ backgroundColor })}
        value={settings.backgroundColor}
      />

      <div className="space-y-2">
        <Label>Caption font</Label>
        <Select
          onValueChange={(fontFamily) => updateStyle({ fontFamily })}
          value={style.fontFamily}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {isCustomFont && (
              <SelectItem value={style.fontFamily}>Theme font</SelectItem>
            )}
            {CAPTION_FONTS.map((font) => (
              <SelectItem key={font.family} value={font.family}>
                <span style={{ fontFamily: font.family }}>{font.label}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ColorField
        label="Caption color"
        onChange={(color) => updateStyle({ color })}
        value={style.color}
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Caption size</Label>
          <span className="text-muted-foreground text-sm">
            {Math.round(style.scale * 100)}%
          </span>
        </div>
        <Slider
          max={2}
          min={0.5}
          onPointerDown={() => beginPointerGesture("Change caption size")}
          onValueChange={([scale]) => updateStyle({ scale })}
          step={0.05}
          value={[style.scale]}
        />
      </div>

      <div className="flex gap-2">
        <Button
          aria-pressed={style.shadow}
          className="flex-1"
          onClick={() => updateStyle({ shadow: !style.shadow })}
          size="sm"
          variant={style.shadow ? "default" : "outline"}
        >
          Shadow
        </Button>
        <Button
          aria-pressed={style.background ?? false}
          className="flex-1"
          onClick={() => updateStyle({ background: !style.background })}
          size="sm"
          variant={style.background ? "default" : "outline"}
        >
          Text box
        </Button>
      </div>
    </div>
  );
}
