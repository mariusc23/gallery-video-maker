import type { CaptionStyle, TransitionType } from "@/types";
import type { MotionPreset } from "@/utils/motionPresets";

export interface Theme {
  accentColor: string;
  backgroundColor: string;
  beatPulse?: number;
  beatsPerSlide?: number;
  captionStyle: CaptionStyle;
  description: string;
  id: string;
  motion: MotionPreset;
  name: string;
  slideDuration: number; // in frames at 30fps
  transitionDuration: number; // in frames at 30fps
  transitionTypes: TransitionType[];
}

export const THEMES: Theme[] = [
  {
    accentColor: "#94a3b8",
    backgroundColor: "#111827",
    captionStyle: {
      color: "#f8fafc",
      fontFamily: "Inter, system-ui, sans-serif",
      scale: 0.9,
      shadow: true,
    },
    description: "Long fades, 5 s slides, gentle motion",
    id: "calm",
    motion: "gentle",
    name: "Calm",
    slideDuration: 150,
    transitionDuration: 30,
    transitionTypes: ["fade"],
  },
  {
    accentColor: "#facc15",
    backgroundColor: "#0a0a0a",
    beatPulse: 0.04,
    beatsPerSlide: 2,
    captionStyle: {
      color: "#facc15",
      fontFamily: "'Arial Black', Impact, system-ui, sans-serif",
      scale: 1.2,
      shadow: true,
    },
    description: "Quick cuts on the beat, zoom and slide transitions",
    id: "energetic",
    motion: "dynamic",
    name: "Energetic",
    slideDuration: 45,
    transitionDuration: 8,
    transitionTypes: ["zoom", "slide"],
  },
  {
    accentColor: "#e5e5e5",
    backgroundColor: "#000000",
    captionStyle: {
      color: "#ffffff",
      fontFamily: "Inter, system-ui, sans-serif",
      scale: 1,
      shadow: true,
    },
    description: "3 s slides with short fades, no motion",
    id: "classic",
    motion: "none",
    name: "Classic",
    slideDuration: 90,
    transitionDuration: 15,
    transitionTypes: ["fade"],
  },
  {
    accentColor: "#d6b98c",
    backgroundColor: "#000000",
    captionStyle: {
      color: "#f5f0e6",
      fontFamily: "Georgia, 'Times New Roman', serif",
      scale: 1,
      shadow: false,
    },
    description:
      "Black frame, serif captions, pans across faces, blur transitions",
    id: "cinematic",
    motion: "faces",
    name: "Cinematic",
    slideDuration: 120,
    transitionDuration: 24,
    transitionTypes: ["blur"],
  },
  {
    accentColor: "#f472b6",
    backgroundColor: "#fff7ed",
    beatPulse: 0.02,
    beatsPerSlide: 4,
    captionStyle: {
      background: true,
      color: "#1f2937",
      fontFamily: "'Trebuchet MS', 'Avenir Next', system-ui, sans-serif",
      scale: 1.1,
      shadow: false,
    },
    description: "Bright frame, bouncy slide, zoom and rotate transitions",
    id: "playful",
    motion: "dynamic",
    name: "Playful",
    slideDuration: 75,
    transitionDuration: 12,
    transitionTypes: ["slide", "zoom", "rotate"],
  },
];

export function findTheme(themeId: string | undefined): Theme | undefined {
  return THEMES.find((theme) => theme.id === themeId);
}
