export type AspectRatioId = "1:1" | "9:16" | "16:9";

export interface AudioTrack {
  beats?: number[]; // seconds from the start of the file
  bpm?: number;
  duckUnderClips: boolean;
  duration: number; // seconds, length of the whole file
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  file: File;
  id: string;
  name: string;
  startTime: number; // seconds, position on the timeline
  trimEnd?: number; // seconds from the start of the file
  trimStart: number; // seconds from the start of the file
  url: string;
  volume: number; // 0-1
}

// What fills the rest of a slot around a photo that is fitted, not cropped
export type Backdrop = "blur" | "color";

export type CaptionEmphasis = "caption" | "title";

export type CaptionPosition = "bottom" | "center" | "top";

export interface CaptionStyle {
  background?: boolean; // box behind the text
  color: string;
  fontFamily: string;
  scale: number; // 1 = default size
  shadow: boolean;
}

// Normalized 0-1 box, origin at the top-left of the image
export interface FaceBox {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface GeoLocation {
  latitude: number;
  longitude: number;
}

export type MediaKind = "image" | "video";

export interface MotionFrame {
  offsetX: number; // -1 to 1, same meaning as SlotCropConfig.offsetX
  offsetY: number; // -1 to 1, same meaning as SlotCropConfig.offsetY
  scale: number; // 1 = the cover crop, greater than 1 zooms in
}

// Crop configuration for a photo slot
export type ObjectFit = "contain" | "cover";

// Photo entity
export interface Photo {
  aspectRatio: number;
  faceCenter?: { x: number; y: number }; // Normalized 0-1 position of detected face center
  faces?: FaceBox[];
  file: File;
  hash?: string; // perceptual hash, hex
  height: number;
  id: string;
  kind: MediaKind;
  location?: GeoLocation;
  sharpness?: number; // variance of the Laplacian on a small grayscale copy
  subject?: { x: number; y: number }; // set by hand; replaces the detected faces
  takenAt?: number; // ms since epoch, from EXIF or file metadata
  thumbnail: string; // base64 data URL for thumbnails
  url: string; // Object URL for display
  video?: VideoInfo;
  width: number;
}

export interface ProjectSettings {
  aspectRatio: AspectRatioId;
  backdrop: Backdrop;
  backgroundColor: string;
  beatPulse: number; // extra zoom on each beat, 0 = off
  captionStyle: CaptionStyle;
  collageGap: number; // fraction of the frame's short side
  cornerRadius: number; // fraction of the frame's short side
  themeId?: string;
}

export interface SlideCaption {
  emphasis?: CaptionEmphasis;
  position: CaptionPosition;
  subtitle?: string;
  text: string;
}

export interface SlotCropConfig {
  motion?: SlotMotion;
  muted?: boolean;
  objectFit: ObjectFit;
  offsetX: number; // -1 to 1, 0 = centered
  offsetY: number; // -1 to 1, 0 = centered
  scale?: number; // zoom when there is no motion, 1 = the cover crop
  speed?: number; // playback rate of a clip, 1 when undefined
  trimEnd?: number; // in frames at 30fps from the start of the clip
  trimStart?: number; // in frames at 30fps from the start of the clip
}

export interface SlotMotion {
  end: MotionFrame;
  start: MotionFrame;
}

export interface TransitionConfig {
  duration: number; // in frames (30fps)
  type: TransitionType;
}

// Transition types
export type TransitionType =
  "blur" | "fade" | "kenBurns" | "none" | "rotate" | "slide" | "zoom";

export interface VideoInfo {
  audioChannels: number;
  audioSampleRate: number;
  duration: number; // seconds
  frameRate: number;
  hasAudio: boolean;
  startTime: number; // seconds, timestamp of the first frame in the file
}

export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  aspectRatio: "16:9",
  backdrop: "color",
  backgroundColor: "#000000",
  beatPulse: 0,
  captionStyle: {
    background: false,
    color: "#ffffff",
    fontFamily: "Inter, system-ui, sans-serif",
    scale: 1,
    shadow: true,
  },
  collageGap: 0,
  cornerRadius: 0,
};

export const DEFAULT_SLOT_CROP: SlotCropConfig = {
  objectFit: "cover",
  offsetX: 0,
  offsetY: 0,
};

// Application state
export interface AppState {
  currentSlideId: null | string;
  fps: number;
  isPlaying: boolean;
  photos: Record<string, Photo>; // Keyed by ID
  playheadFrame: number;
  selectedSlideIds: Set<string>;
  slides: Slide[];
}

export interface CollageLayout {
  aspectRatio: number; // 16/9 for video
  frameAspects?: AspectRatioId[]; // frames this layout suits; all when unset
  id: string;
  name: string;
  photoCount: number; // 1-12 (includes single photo)
  slots: LayoutSlot[];
}

// Collage layout definitions
export interface LayoutSlot {
  height: number; // percentage 0-100
  id: string;
  width: number; // percentage 0-100
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  zIndex?: number;
}

// Slide type - all slides are now treated as layouts with photo slots
export interface Slide {
  backgroundColor?: string;
  blurred?: boolean; // slots show only their blurred backdrop, as behind a title
  caption?: SlideCaption;
  duration: number; // in frames at 30fps
  id: string;
  layoutId: string;
  photoIds: string[]; // Must match layout photoCount
  slotCrops?: SlotCropConfig[]; // Optional crop config per slot, parallel to photoIds
  transition: TransitionConfig;
}
