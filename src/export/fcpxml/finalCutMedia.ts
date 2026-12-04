import type { AudioCodec, InputFormat, VideoCodec } from "mediabunny";

const FINAL_CUT_EXTENSIONS = new Set([".m4v", ".mov", ".mp4"]);
const FINAL_CUT_VIDEO_CODECS = new Set<VideoCodec>(["avc", "hevc", "prores"]);
const FINAL_CUT_AUDIO_CODECS = new Set<AudioCodec>([
  "aac",
  "mp3",
  "pcm-f32",
  "pcm-f32be",
  "pcm-s16",
  "pcm-s16be",
  "pcm-s24",
  "pcm-s24be",
  "pcm-s32",
  "pcm-s32be",
]);

const FINAL_CUT_AUDIO_EXTENSIONS = new Set([
  ".aif",
  ".aiff",
  ".m4a",
  ".mp3",
  ".wav",
]);

export interface FinalCutAudio {
  audioChannels: number;
  audioRate: number;
  data: Uint8Array;
  extension: string;
}

export interface FinalCutClipPlan {
  audio: AudioCodec | null;
  convert: boolean;
  video: null | VideoCodec;
}

export function finalCutExtension(extension: string): string {
  return FINAL_CUT_EXTENSIONS.has(extension) ? extension : ".mp4";
}

export function planFinalCutAudio(
  extension: string,
  codec: AudioCodec | null
): { convert: boolean; extension: string } {
  const readable =
    FINAL_CUT_AUDIO_EXTENSIONS.has(extension) &&
    codec !== null &&
    FINAL_CUT_AUDIO_CODECS.has(codec);
  return readable
    ? { convert: false, extension }
    : { convert: true, extension: ".m4a" };
}

export function planFinalCutClip(
  isIsobmff: boolean,
  video: null | VideoCodec,
  audio: AudioCodec | null | undefined
): FinalCutClipPlan {
  const videoReadable = video !== null && FINAL_CUT_VIDEO_CODECS.has(video);
  const audioReadable =
    audio === undefined ||
    (audio !== null && FINAL_CUT_AUDIO_CODECS.has(audio));
  return {
    audio: audio ?? null,
    convert: !isIsobmff || !videoReadable || !audioReadable,
    video,
  };
}

export async function readFinalCutAudio(file: File): Promise<FinalCutAudio> {
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    getFirstEncodableAudioCodec,
    Input,
    Mp4OutputFormat,
    Output,
    Quality,
  } = await import("mediabunny");

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error(`${file.name} has no audio`);
    const audioChannels = await track.getNumberOfChannels();
    const audioRate = await track.getSampleRate();
    const extension = /\.[A-Za-z0-9]+$/.exec(file.name)?.[0].toLowerCase();
    const plan = planFinalCutAudio(extension ?? "", await track.getCodec());
    if (!plan.convert) {
      return {
        audioChannels,
        audioRate,
        data: new Uint8Array(await file.arrayBuffer()),
        extension: plan.extension,
      };
    }

    const quality = new Quality("very-high");
    const codec = await getFirstEncodableAudioCodec(["aac"], {
      numberOfChannels: audioChannels,
      quality,
      sampleRate: audioRate,
    });
    if (!codec) {
      throw new Error(
        `This browser can't encode AAC audio, so ${file.name} can't be converted for Final Cut Pro`
      );
    }
    const target = new BufferTarget();
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target,
    });
    const conversion = await Conversion.init({
      audio: { bitrate: quality, codec },
      input,
      output,
      tracks: "primary",
    });
    if (!conversion.isValid || conversion.utilizedTracks.length === 0) {
      throw new Error(`Could not convert ${file.name} for Final Cut Pro`);
    }
    await conversion.execute();
    if (!target.buffer) {
      throw new Error(`Converting ${file.name} produced no data`);
    }
    return {
      audioChannels,
      audioRate,
      data: new Uint8Array(target.buffer),
      extension: plan.extension,
    };
  } finally {
    input.dispose();
  }
}

export async function readFinalCutClip(
  file: File,
  fileName: string
): Promise<Uint8Array> {
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    getFirstEncodableAudioCodec,
    getFirstEncodableVideoCodec,
    Input,
    IsobmffInputFormat,
    MovOutputFormat,
    Mp4OutputFormat,
    Output,
    Quality,
  } = await import("mediabunny");

  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const format: InputFormat = await input.getFormat();
    const videoTrack = await input.getPrimaryVideoTrack();
    const audioTrack = await input.getPrimaryAudioTrack();
    const plan = planFinalCutClip(
      format instanceof IsobmffInputFormat,
      videoTrack ? await videoTrack.getCodec() : null,
      audioTrack ? await audioTrack.getCodec() : undefined
    );
    if (!plan.convert) return new Uint8Array(await file.arrayBuffer());

    const quality = new Quality("very-high");
    const videoCodec =
      plan.video && FINAL_CUT_VIDEO_CODECS.has(plan.video)
        ? plan.video
        : await getFirstEncodableVideoCodec(["avc", "hevc"], {
            height: await videoTrack?.getDisplayHeight(),
            quality,
            width: await videoTrack?.getDisplayWidth(),
          });
    const audioCodec =
      !audioTrack || (plan.audio && FINAL_CUT_AUDIO_CODECS.has(plan.audio))
        ? plan.audio
        : await getFirstEncodableAudioCodec(["aac"], {
            numberOfChannels: await audioTrack.getNumberOfChannels(),
            quality,
            sampleRate: await audioTrack.getSampleRate(),
          });
    if (!videoCodec) {
      throw new Error(
        `This browser can't encode H.264 or HEVC video, so ${file.name} can't be converted for Final Cut Pro`
      );
    }
    if (audioTrack && !audioCodec) {
      throw new Error(
        `This browser can't encode AAC audio, so ${file.name} can't be converted for Final Cut Pro`
      );
    }

    const target = new BufferTarget();
    const output = new Output({
      format: fileName.toLowerCase().endsWith(".mov")
        ? new MovOutputFormat({ fastStart: "in-memory" })
        : new Mp4OutputFormat({ fastStart: "in-memory" }),
      target,
    });
    const conversion = await Conversion.init({
      audio: audioCodec ? { bitrate: quality, codec: audioCodec } : undefined,
      input,
      output,
      tracks: "primary",
      video: { bitrate: quality, codec: videoCodec },
    });
    if (!conversion.isValid || conversion.utilizedTracks.length === 0) {
      const reasons = conversion.discardedTracks
        .map(({ reason, track }) => `${track.type}: ${reason}`)
        .join(", ");
      throw new Error(
        `Could not convert ${file.name} for Final Cut Pro (${reasons})`
      );
    }
    await conversion.execute();
    if (!target.buffer) {
      throw new Error(`Converting ${file.name} produced no data`);
    }
    return new Uint8Array(target.buffer);
  } finally {
    input.dispose();
  }
}
