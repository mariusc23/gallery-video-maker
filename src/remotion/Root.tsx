import { Composition } from "remotion";

import { resolutionFor } from "@/export/types";
import { useGalleryStore } from "@/store/useGalleryStore";

import { VideoComposition } from "./VideoComposition";

export const RemotionRoot: React.FC = () => {
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const { height, width } = resolutionFor("1080p", aspectRatio);
  return (
    <>
      <Composition
        component={VideoComposition}
        durationInFrames={300} // Default 10 seconds, will be overridden by Player
        fps={30}
        height={height}
        id="GalleryVideo"
        width={width}
      />
    </>
  );
};
