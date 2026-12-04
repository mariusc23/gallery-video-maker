import type { AudioTrack, Photo, Slide, VideoInfo } from "@/types";

export function makeAudioTrack(
  id: string,
  duration = 60,
  overrides: Partial<AudioTrack> = {}
): AudioTrack {
  return {
    duckUnderClips: true,
    duration,
    fadeIn: 0,
    fadeOut: 0,
    file: new File([id], `${id}.mp3`, { type: "audio/mpeg" }),
    id,
    name: id,
    startTime: 0,
    trimStart: 0,
    url: `blob:${id}`,
    volume: 1,
    ...overrides,
  };
}

export function makePhoto(id: string, aspectRatio = 1.5): Photo {
  return {
    aspectRatio,
    file: new File([id], `${id}.jpg`, { type: "image/jpeg" }),
    height: 1000,
    id,
    kind: "image",
    thumbnail: "",
    url: `blob:${id}`,
    width: Math.round(1000 * aspectRatio),
  };
}

export function makeSlide(
  id: string,
  photoIds: string[],
  layoutId = "single"
): Slide {
  return {
    duration: 90,
    id,
    layoutId,
    photoIds,
    slotCrops: photoIds.map(() => ({
      objectFit: "cover",
      offsetX: 0,
      offsetY: 0,
    })),
    transition: { duration: 15, type: "fade" },
  };
}

export function makeVideo(
  id: string,
  duration: number,
  video: Partial<VideoInfo> = {}
): Photo {
  return {
    aspectRatio: 16 / 9,
    file: new File([id], `${id}.mp4`, { type: "video/mp4" }),
    height: 1080,
    id,
    kind: "video",
    thumbnail: "",
    url: `blob:${id}`,
    video: {
      audioChannels: 2,
      audioSampleRate: 48000,
      duration,
      frameRate: 30,
      hasAudio: true,
      startTime: 0,
      ...video,
    },
    width: 1920,
  };
}
