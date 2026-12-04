export interface CaptionFont {
  family: string;
  label: string;
}

// System font stacks only, so captions render offline and the preview and the
// export pick the same installed face.
export const CAPTION_FONTS: CaptionFont[] = [
  { family: "Inter, system-ui, sans-serif", label: "Sans" },
  {
    family:
      "ui-rounded, 'SF Pro Rounded', 'Arial Rounded MT Bold', system-ui, sans-serif",
    label: "Rounded",
  },
  {
    family: "'Avenir Next Condensed', 'Arial Narrow', sans-serif",
    label: "Condensed",
  },
  {
    family: "ui-serif, 'New York', Georgia, 'Times New Roman', serif",
    label: "Serif",
  },
  {
    family: "Didot, 'Bodoni 72', 'Bodoni MT', Georgia, serif",
    label: "Elegant",
  },
  {
    family: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
    label: "Typewriter",
  },
  {
    family: "'Bradley Hand', 'Segoe Print', 'Comic Sans MS', cursive",
    label: "Handwritten",
  },
];
