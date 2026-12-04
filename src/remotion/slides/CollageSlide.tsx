import {
  AbsoluteFill,
  Freeze,
  Html5Video,
  Img,
  useCurrentFrame,
} from "remotion";

import type { Photo, Slide, SlotCropConfig } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { useGalleryStore } from "@/store/useGalleryStore";
import { clipRange, isVideo } from "@/utils/clipTiming";
import { getCropStyles, getSlotCropConfig } from "@/utils/cropUtils";
import { slideBackground } from "@/utils/drawCaption";

import { CaptionOverlay } from "./CaptionOverlay";

interface CollageSlideProps {
  slide: Slide;
}

export const CollageSlide: React.FC<CollageSlideProps> = ({ slide }) => {
  const photos = useGalleryStore((state) => state.photos);
  const settings = useGalleryStore((state) => state.settings);
  const background = slideBackground(slide, settings);
  const layout = COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId);

  if (!layout) {
    return (
      <AbsoluteFill
        style={{
          alignItems: "center",
          backgroundColor: "#000",
          color: "#fff",
          display: "flex",
          justifyContent: "center",
        }}
      >
        Layout not found
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: background }}>
      {layout.slots.map((slot, idx) => {
        const photoId = slide.photoIds[idx];
        const photo = photoId ? photos[photoId] : null;

        if (!photo) {
          return (
            <div
              key={slot.id}
              style={{
                alignItems: "center",
                backgroundColor: "#333",
                color: "#666",
                display: "flex",
                fontSize: 24,
                height: `${slot.height}%`,
                justifyContent: "center",
                left: `${slot.x}%`,
                position: "absolute",
                top: `${slot.y}%`,
                width: `${slot.width}%`,
              }}
            >
              Empty
            </div>
          );
        }

        const cropConfig = getSlotCropConfig(slide.slotCrops, idx);
        const cropStyles = getCropStyles(cropConfig);

        return (
          <div
            key={slot.id}
            style={{
              backgroundColor: background,
              height: `${slot.height}%`,
              left: `${slot.x}%`,
              overflow: "hidden",
              position: "absolute",
              top: `${slot.y}%`,
              width: `${slot.width}%`,
              zIndex: slot.zIndex || 0,
            }}
          >
            {isVideo(photo) ? (
              <ClipView crop={cropConfig} photo={photo} style={cropStyles} />
            ) : (
              <Img src={photo.url} style={cropStyles} />
            )}
          </div>
        );
      })}
      <CaptionOverlay slide={slide} />
    </AbsoluteFill>
  );
};

interface ClipViewProps {
  crop: SlotCropConfig;
  photo: Photo;
  style: React.CSSProperties;
}

const ClipView: React.FC<ClipViewProps> = ({ crop, photo, style }) => {
  const frame = useCurrentFrame();
  const range = clipRange(photo, crop);
  const length = range.end - range.start;

  return (
    <Freeze active={frame >= length} frame={length - 1}>
      <Html5Video
        muted={crop.muted || !photo.video?.hasAudio}
        src={photo.url}
        style={style}
        trimBefore={range.start}
      />
    </Freeze>
  );
};
