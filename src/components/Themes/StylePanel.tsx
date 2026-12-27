import { Badge } from "@mariusc23/react/badge";
import { Button } from "@mariusc23/react/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@mariusc23/react/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { Slider } from "@mariusc23/react/slider";
import { toast } from "@mariusc23/react/toast";
import { useState } from "react";

import type { Backdrop, CaptionStyle } from "@/types";

import { notifyChange } from "@/app/notify";
import { ColorField } from "@/components/Captions/ColorField";
import { OptionSwitch } from "@/components/Layout/OptionSwitch";
import {
  Field,
  FieldGroup,
  Hint,
  Panel,
  PanelSection,
  SwitchField,
} from "@/components/Layout/Panel";
import { CAPTION_FONTS } from "@/data/captionFonts";
import { frameAspect } from "@/data/layouts";
import { findTheme, type Theme, THEMES } from "@/data/themes";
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
  toastId: string;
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
  const fonts = [
    ...(isCustomFont ? [{ label: "Theme font", value: style.fontFamily }] : []),
    ...CAPTION_FONTS.map((font) => ({ label: font.label, value: font.family })),
  ];
  const updateStyle = (updates: Partial<CaptionStyle>) =>
    updateSettings({ captionStyle: { ...style, ...updates } });

  return (
    <PanelSection title="Captions and titles">
      <Field label="Font">
        <Select
          items={fonts}
          onValueChange={(fontFamily) =>
            fontFamily && updateStyle({ fontFamily })
          }
          value={style.fontFamily}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {fonts.map((font) => (
              <SelectItem key={font.value} value={font.value}>
                <span style={{ fontFamily: font.value }}>{font.label}</span>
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
      <Slider
        formatValue={(scale) => `${Math.round(scale * 100)}%`}
        label="Size"
        max={2}
        min={0.5}
        onPointerDownCapture={() => beginPointerGesture("Change caption size")}
        onValueChange={(scale) => updateStyle({ scale })}
        step={0.05}
        value={style.scale}
      />
      <SwitchField
        checked={style.shadow}
        label="Shadow"
        onChange={() => updateStyle({ shadow: !style.shadow })}
      />
      <SwitchField
        checked={style.background ?? false}
        label="Text box"
        onChange={() => updateStyle({ background: !style.background })}
      />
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
      <FieldGroup label="Around fitted photos">
        <OptionSwitch
          aria-label="Around fitted photos"
          onChange={(backdrop) => updateSettings({ backdrop })}
          options={BACKDROPS}
          value={settings.backdrop}
        />
      </FieldGroup>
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
    <Slider
      formatValue={(next) =>
        next === 0 ? "None" : `${(next * 100).toFixed(1)}%`
      }
      label={label}
      max={max}
      min={0}
      onPointerDownCapture={() => beginPointerGesture(gestureLabel)}
      onValueChange={onChange}
      step={0.0025}
      value={value}
    />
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
    <Item
      className="flex-nowrap gap-3 p-1.5 text-left"
      render={
        <button aria-pressed={isChosen} onClick={onChoose} type="button" />
      }
      selected={isChosen}
      size="sm"
      title={themeSummary(theme)}
      variant="outline"
    >
      <ItemMedia>
        <ThemeSwatch aspect={aspect} height={40} theme={theme} />
      </ItemMedia>
      <ItemContent className="gap-0.5">
        <ItemTitle>
          {theme.name}
          {isCurrent && <Badge variant="secondary">In use</Badge>}
        </ItemTitle>
        <ItemDescription className="line-clamp-1 text-xs">
          {theme.description}
        </ItemDescription>
      </ItemContent>
    </Item>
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
    toast.close(livePreview.toastId);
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
        <div className="bg-muted space-y-2 rounded-lg p-2.5">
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
