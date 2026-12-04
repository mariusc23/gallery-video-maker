import { Check, Palette } from "lucide-react";
import { useState } from "react";

import type { Theme } from "@/data/themes";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { frameAspect } from "@/data/layouts";
import { findTheme, THEMES } from "@/data/themes";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";

import { ThemeSwatch } from "./ThemeSwatch";

export function ThemePicker() {
  const themeId = useGalleryStore((state) => state.settings.themeId);
  const [open, setOpen] = useState(false);
  const current = findTheme(themeId);

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        size="sm"
        title="Choose a theme"
        variant="ghost"
      >
        <Palette className="mr-2 h-4 w-4" />
        {current?.name ?? "Theme"}
      </Button>
      {open && <ThemeDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function ThemeDialog({ onClose }: { onClose: () => void }) {
  const themeId = useGalleryStore((state) => state.settings.themeId);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const slideCount = useGalleryStore((state) => state.slides.length);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const applyTheme = useGalleryStore((state) => state.applyTheme);
  const [chosenId, setChosenId] = useState(themeId ?? THEMES[0].id);
  const aspect = frameAspect(aspectRatio);
  const selectedCount = selectedSlideIds.size;
  const canApplyToSelection = selectedCount > 0 && selectedCount < slideCount;

  const apply = (slideIds?: string[]) => {
    applyTheme(chosenId, slideIds);
    onClose();
  };

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Theme</DialogTitle>
          <DialogDescription>
            A theme sets the background, caption style, slide length,
            transitions and motion. When the music has beats, themes that count
            beats end each slide on a beat. You can undo it.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          {THEMES.map((theme) => (
            <button
              aria-pressed={theme.id === chosenId}
              className={cn(
                "hover:bg-accent flex items-center gap-3 rounded-md border p-2 text-left transition-colors",
                theme.id === chosenId && "border-primary ring-primary ring-1"
              )}
              key={theme.id}
              onClick={() => setChosenId(theme.id)}
              type="button"
            >
              <ThemeSwatch aspect={aspect} theme={theme} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  {theme.name}
                  {theme.id === themeId && (
                    <Check aria-label="Current theme" className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className="text-muted-foreground text-xs">
                  {theme.description}
                </div>
                <div className="text-muted-foreground truncate text-xs">
                  {themeSummary(theme)}
                </div>
              </div>
            </button>
          ))}
        </div>

        <DialogFooter>
          <Button onClick={onClose} variant="ghost">
            Cancel
          </Button>
          {canApplyToSelection && (
            <Button
              onClick={() => apply([...selectedSlideIds])}
              variant="outline"
            >
              Apply to {selectedCount} selected
            </Button>
          )}
          <Button onClick={() => apply()}>
            Apply to {slideCount === 1 ? "slide" : "all slides"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function themeSummary(theme: Theme): string {
  const length = theme.beatsPerSlide
    ? `${(theme.slideDuration / 30).toFixed(1)} s or ${theme.beatsPerSlide} beats`
    : `${(theme.slideDuration / 30).toFixed(1)} s`;
  const motion = theme.motion === "none" ? "no" : theme.motion;
  return `${length} · ${theme.transitionTypes.join(", ")} · ${motion} motion`;
}
