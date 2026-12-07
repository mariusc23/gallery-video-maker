import { Check } from "lucide-react";
import { useState } from "react";

import type { Backdrop, CaptionStyle } from "@/types";

import { notifyChange } from "@/app/notify";
import { dismissToast } from "@/app/toasts";
import { ColorField } from "@/components/Captions/ColorField";
import { Field, Hint, Panel, PanelSection } from "@/components/Layout/Panel";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { CAPTION_FONTS } from "@/data/captionFonts";
import { frameAspect } from "@/data/layouts";
import { findTheme, type Theme, THEMES } from "@/data/themes";
import { cn } from "@/lib/utils";
import {
  beginPointerGesture,
  lastChange,
  undoChange,
  useHistoryStore,
} from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";
import { resolveCaptionStyle } from "@/utils/drawCaption";
import { MAX_COLLAGE_GAP, MAX_CORNER_RADIUS } from "@/utils/projectSettings";

import { ThemeSwatch } from "./ThemeSwatch";

const BACKDROPS: { label: string; value: Backdrop }[] = [
  { label: "Color", value: "color" },
  { label: "Blurred photo", value: "blur" },
];

interface ThemePreview {
  change: object;
  themeId: string;
  toastId: number;
}

export function StylePanel() {
  const themeId = useGalleryStore((state) => state.settings.themeId);
  return (
    <Panel subtitle={findTheme(themeId)?.name ?? "Custom"} title="Style">
      <ThemeSection />
      <LookSection />
      <CaptionSection />
    </Panel>
  );
}

function CaptionSection() {
  const settings = useGalleryStore((state) => state.settings);
  const updateSettings = useGalleryStore((state) => state.updateSettings);
  const style = resolveCaptionStyle(settings.captionStyle);
  const isCustomFont = !CAPTION_FONTS.some(
    (font) => font.family === style.fontFamily
  );
  const updateStyle = (updates: Partial<CaptionStyle>) =>
    updateSettings({ captionStyle: { ...style, ...updates } });

  return (
    <PanelSection title="Captions and titles">
      <Field label="Font">
        <Select
          onValueChange={(fontFamily) => updateStyle({ fontFamily })}
          value={style.fontFamily}
        >
          <SelectTrigger aria-label="Caption font" className="w-full" size="sm">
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
      </Field>
      <ColorField
        label="Color"
        onChange={(color) => updateStyle({ color })}
        value={style.color}
      />
      <Field label="Size" value={`${Math.round(style.scale * 100)}%`}>
        <Slider
          aria-label="Caption size"
          max={2}
          min={0.5}
          onPointerDown={() => beginPointerGesture("Change caption size")}
          onValueChange={([scale]) => updateStyle({ scale })}
          step={0.05}
          value={[style.scale]}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <ToggleButton
          onClick={() => updateStyle({ shadow: !style.shadow })}
          pressed={style.shadow}
        >
          Shadow
        </ToggleButton>
        <ToggleButton
          onClick={() => updateStyle({ background: !style.background })}
          pressed={style.background ?? false}
        >
          Text box
        </ToggleButton>
      </div>
    </PanelSection>
  );
}

function LookSection() {
  const settings = useGalleryStore((state) => state.settings);
  const updateSettings = useGalleryStore((state) => state.updateSettings);

  return (
    <PanelSection title="Frame and photos">
      <ColorField
        label="Background"
        onChange={(backgroundColor) => updateSettings({ backgroundColor })}
        value={settings.backgroundColor}
      />
      <Field label="Around fitted photos">
        <SegmentedControl
          aria-label="Around fitted photos"
          onChange={(backdrop) => updateSettings({ backdrop })}
          options={BACKDROPS}
          value={settings.backdrop}
        />
      </Field>
      <PercentSlider
        gestureLabel="Change photo spacing"
        label="Space between photos"
        max={MAX_COLLAGE_GAP}
        onChange={(collageGap) => updateSettings({ collageGap })}
        value={settings.collageGap}
      />
      <PercentSlider
        gestureLabel="Change corner rounding"
        label="Round corners"
        max={MAX_CORNER_RADIUS}
        onChange={(cornerRadius) => updateSettings({ cornerRadius })}
        value={settings.cornerRadius}
      />
    </PanelSection>
  );
}

function PercentSlider({
  gestureLabel,
  label,
  max,
  onChange,
  value,
}: {
  gestureLabel: string;
  label: string;
  max: number;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <Field
      label={label}
      value={value === 0 ? "None" : `${(value * 100).toFixed(1)}%`}
    >
      <Slider
        aria-label={label}
        max={max}
        min={0}
        onPointerDown={() => beginPointerGesture(gestureLabel)}
        onValueChange={([next]) => onChange(next)}
        step={0.0025}
        value={[value]}
      />
    </Field>
  );
}

function ThemeOption({
  aspect,
  isChosen,
  isCurrent,
  onChoose,
  theme,
}: {
  aspect: number;
  isChosen: boolean;
  isCurrent: boolean;
  onChoose: () => void;
  theme: Theme;
}) {
  return (
    <button
      aria-pressed={isChosen}
      className={cn(
        "hover:bg-accent flex items-center gap-3 rounded-lg border border-transparent p-1.5 text-left transition-colors",
        isChosen && "border-primary bg-accent ring-primary ring-1"
      )}
      onClick={onChoose}
      title={themeSummary(theme)}
      type="button"
    >
      <ThemeSwatch aspect={aspect} height={40} theme={theme} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          {theme.name}
          {isCurrent && (
            <span className="text-primary flex items-center gap-0.5 text-[10px] font-semibold">
              <Check className="size-3" strokeWidth={3} />
              In use
            </span>
          )}
        </div>
        <div className="text-muted-foreground truncate text-xs">
          {theme.description}
        </div>
      </div>
    </button>
  );
}

// Choosing a theme applies it at once, so the preview shows the real result.
// Choosing another theme right after replaces it, so trying themes on leaves
// one undo step.
function ThemeSection() {
  const themeId = useGalleryStore((state) => state.settings.themeId);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const slideCount = useGalleryStore((state) => state.slides.length);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const applyTheme = useGalleryStore((state) => state.applyTheme);
  useHistoryStore((state) => state.undoLabel);
  const [preview, setPreview] = useState<null | ThemePreview>(null);
  const livePreview =
    preview && lastChange() === preview.change ? preview : null;
  const previewed = THEMES.find((theme) => theme.id === livePreview?.themeId);
  const aspect = Math.min(1.5, frameAspect(aspectRatio));
  const selectedCount = selectedSlideIds.size;
  const canApplyToSelection = selectedCount > 0 && selectedCount < slideCount;

  const revert = () => {
    if (!livePreview) return;
    undoChange(livePreview.change);
    dismissToast(livePreview.toastId);
    setPreview(null);
  };

  const apply = (theme: Theme, slideIds?: string[]) => {
    revert();
    applyTheme(theme.id, slideIds);
    const toastId = notifyChange(
      slideIds
        ? `Applied ${theme.name} to ${slideIds.length} slides`
        : `Applied ${theme.name} theme`
    );
    const change = lastChange();
    setPreview(
      change && !slideIds ? { change, themeId: theme.id, toastId } : null
    );
  };

  return (
    <PanelSection title="Theme">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
        {THEMES.map((theme) => (
          <ThemeOption
            aspect={aspect}
            isChosen={theme.id === previewed?.id}
            isCurrent={theme.id === themeId}
            key={theme.id}
            onChoose={() => {
              if (theme.id !== previewed?.id) apply(theme);
            }}
            theme={theme}
          />
        ))}
      </div>
      {previewed ? (
        <div className="bg-accent/60 space-y-2 rounded-lg p-2.5">
          <Hint>
            {previewed.name} now sets the background, captions, slide length,
            transitions and motion of every slide.
          </Hint>
          <div className="flex gap-2">
            <Button
              className="flex-1"
              onClick={revert}
              size="sm"
              variant="outline"
            >
              Revert
            </Button>
            {canApplyToSelection && (
              <Button
                className="flex-1"
                onClick={() => apply(previewed, [...selectedSlideIds])}
                size="sm"
                variant="outline"
              >
                Only {selectedCount} selected
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Hint>
          Choose a theme to apply it to every slide. You can revert it or keep
          it for the selected slides only. Themes that count beats end each
          slide on a beat of the music.
        </Hint>
      )}
    </PanelSection>
  );
}

function themeSummary(theme: Theme): string {
  const length = theme.beatsPerSlide
    ? `${(theme.slideDuration / 30).toFixed(1)} s or ${theme.beatsPerSlide} beats`
    : `${(theme.slideDuration / 30).toFixed(1)} s`;
  const motion = theme.motion === "none" ? "no" : theme.motion;
  return `${length} · ${theme.transitionTypes.join(", ")} · ${motion} motion`;
}

function ToggleButton({
  children,
  onClick,
  pressed,
}: {
  children: React.ReactNode;
  onClick: () => void;
  pressed: boolean;
}) {
  return (
    <Button
      aria-pressed={pressed}
      className={cn(pressed && "ring-primary/40 ring-1")}
      onClick={onClick}
      size="sm"
      variant={pressed ? "secondary" : "outline"}
    >
      {pressed && <Check />}
      {children}
    </Button>
  );
}
