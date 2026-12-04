import type { AudioTrack } from "@/types";

import { generateId } from "@/utils/photoUtils";

const AUDIO_EXTENSIONS = /\.(aac|aif|aiff|flac|m4a|mp3|oga|ogg|opus|wav)$/i;

export const AUDIO_FILE_ACCEPT =
  "audio/*,.aac,.aif,.aiff,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav";

export async function createAudioTrack(
  file: File,
  startTime: number
): Promise<AudioTrack> {
  const duration = await probeAudioDuration(file);
  return {
    duckUnderClips: true,
    duration,
    fadeIn: 0,
    fadeOut: 0,
    file,
    id: generateId(),
    name: file.name.replace(/\.[^.]+$/, "") || "Music",
    startTime,
    trimStart: 0,
    url: URL.createObjectURL(file),
    volume: 1,
  };
}

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || AUDIO_EXTENSIONS.test(file.name);
}

async function probeAudioDuration(file: File): Promise<number> {
  const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error(`${file.name} has no audio`);
    if (!(await track.canDecode())) {
      throw new Error(
        `${file.name} uses an audio codec this browser can't play`
      );
    }
    const duration = await track.computeDuration();
    if (!(duration > 0)) throw new Error(`${file.name} has no audio`);
    return duration;
  } finally {
    input.dispose();
  }
}
