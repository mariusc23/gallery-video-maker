import type { MotionFrame, ObjectFit, Photo } from "@/types";

import { isVideo } from "@/utils/clipTiming";
import { imagePlacementStyle, viewportRect } from "@/utils/framing";

interface FramedMediaProps {
  aspect: number;
  framing: MotionFrame;
  objectFit: ObjectFit;
  photo: Photo;
  videoStartSeconds?: number;
}

export function FramedMedia({
  aspect,
  framing,
  objectFit,
  photo,
  videoStartSeconds = 0,
}: FramedMediaProps) {
  const style = imagePlacementStyle(
    viewportRect(objectFit, framing, photo, { height: 1, width: aspect }),
    photo
  );

  if (isVideo(photo)) {
    return (
      <video
        muted
        playsInline
        preload="auto"
        src={`${photo.url}#t=${videoStartSeconds}`}
        style={style}
      />
    );
  }
  return <img alt="" draggable={false} src={photo.url} style={style} />;
}
