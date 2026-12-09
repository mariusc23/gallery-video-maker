import {
  AbsoluteFill,
  Freeze,
  Html5Video,
  Img,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

import type { Photo, Slide, SlotCropConfig } from "@/types";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { useGalleryStore } from "@/store/useGalleryStore";
import { clipLength, clipRange, isVideo } from "@/utils/clipTiming";
import { getSlotCropConfig } from "@/utils/cropUtils";
import { needsBackdrop } from "@/utils/drawBackdrop";
import { slideBackground } from "@/utils/drawCaption";
import {
  imagePlacementStyle,
  motionProgress,
  slotImageScale,
  slotViewport,
} from "@/utils/framing";
import { slotBoxes } from "@/utils/slotBoxes";

import { usePreviewImageUrl } from "../previewImages";
import { CaptionOverlay } from "./CaptionOverlay";
import { SlotBackdrop } from "./SlotBackdrop";

interface CollageSlideProps {
  slide: Slide;
}

export const CollageSlide: React.FC<CollageSlideProps> = ({ slide }) => {
  const photos = useGalleryStore((state) => state.photos);
  const settings = useGalleryStore((state) => state.settings);
  const background = slideBackground(slide, settings);
  const frame = useCurrentFrame();
  const { height, width } = useVideoConfig();
  const progress = motionProgress({ frame, frames: slide.duration });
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

  const boxes = slotBoxes(layout, { height, width }, settings);

  return (
    <AbsoluteFill style={{ backgroundColor: background }}>
      {layout.slots.map((slot, idx) => {
        const photoId = slide.photoIds[idx];
        const photo = photoId ? photos[photoId] : null;
        const { radius, rect } = boxes[idx];
        const boxStyle: React.CSSProperties = {
          borderRadius: radius,
          height: rect.height,
          left: rect.x,
          overflow: "hidden",
          position: "absolute",
          top: rect.y,
          width: rect.width,
        };

        if (!photo) {
          return (
            <div
              key={slot.id}
              style={{
                ...boxStyle,
                alignItems: "center",
                backgroundColor: "#333",
                color: "#666",
                display: "flex",
                fontSize: 24,
                justifyContent: "center",
              }}
            >
              Empty
            </div>
          );
        }

        const cropConfig = getSlotCropConfig(slide.slotCrops, idx);
        const cropStyles = imagePlacementStyle(
          slotViewport(cropConfig, progress, photo, rect),
          photo
        );

        return (
          <div
            key={slot.id}
            style={{
              ...boxStyle,
              backgroundColor: background,
              zIndex: slot.zIndex || 0,
            }}
          >
            {(slide.blurred ||
              needsBackdrop(settings.backdrop, cropConfig)) && (
              <SlotBackdrop photo={photo} size={rect} />
            )}
            {slide.blurred ? null : isVideo(photo) ? (
              <ClipView crop={cropConfig} photo={photo} style={cropStyles} />
            ) : (
              <SlotImage
                photo={photo}
                scale={slotImageScale(cropConfig, photo, rect)}
                style={cropStyles}
              />
            )}
          </div>
        );
      })}
      <CaptionOverlay slide={slide} />
    </AbsoluteFill>
  );
};

interface SlotImageProps {
  photo: Photo;
  scale: number;
  style: React.CSSProperties;
}

const SlotImage: React.FC<SlotImageProps> = ({ photo, scale, style }) => (
  <Img src={usePreviewImageUrl(photo, scale)} style={style} />
);

interface ClipViewProps {
  crop: SlotCropConfig;
  photo: Photo;
  style: React.CSSProperties;
}

const ClipView: React.FC<ClipViewProps> = ({ crop, photo, style }) => {
  const frame = useCurrentFrame();
  const range = clipRange(photo, crop);
  const length = clipLength(range);

  return (
    <Freeze active={frame >= length} frame={length - 1}>
      <Html5Video
        muted={crop.muted || !photo.video?.hasAudio}
        playbackRate={range.speed}
        preservePitch={false}
        src={photo.url}
        style={style}
        trimBefore={range.start}
      />
    </Freeze>
  );
};
