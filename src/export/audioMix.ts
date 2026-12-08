import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";

import type { AudioTrack } from "@/types";

import {
  type MusicEnvelopeContext,
  musicGainCurve,
  musicSpan,
  segmentRanges,
} from "@/audio/musicEnvelope";

import type { AudioSegment } from "./exportTimeline";

export interface MixMusic {
  context: MusicEnvelopeContext;
  tracks: AudioTrack[];
}

export const MIX_CHANNELS = 2;
export const MIX_SAMPLE_RATE = 48_000;

export class AudioMixer {
  private inputs = new Map<
    string,
    { input: Input; sink: AudioBufferSink | null }
  >();
  private music: MixMusic;
  private segments: AudioSegment[];

  constructor(
    segments: AudioSegment[],
    music: MixMusic = {
      context: { duckRanges: [], videoDuration: 0 },
      tracks: [],
    }
  ) {
    this.segments = segments;
    this.music = music;
  }

  close(): void {
    for (const { input } of this.inputs.values()) input.dispose();
    this.inputs.clear();
  }

  async mix(startSample: number, length: number): Promise<AudioBuffer> {
    const context = new OfflineAudioContext(
      MIX_CHANNELS,
      length,
      MIX_SAMPLE_RATE
    );
    const start = startSample / MIX_SAMPLE_RATE;
    const end = (startSample + length) / MIX_SAMPLE_RATE;

    for (const segment of this.segments) {
      const from = Math.max(start, segment.timelineStart);
      const to = Math.min(end, segment.timelineStart + segment.duration);
      if (to <= from) continue;

      const sourceFrom =
        segment.sourceStart + (from - segment.timelineStart) * segment.speed;
      const part = await this.decode(
        segment.photo.id,
        segment.photo.file,
        sourceFrom,
        (to - from) * segment.speed
      );
      if (part)
        schedule(
          context,
          context.destination,
          part,
          from - start,
          (to - from) * segment.speed,
          segment.speed
        );
    }

    for (const track of this.music.tracks) {
      const span = musicSpan(track, this.music.context.videoDuration);
      if (!span) continue;
      const from = Math.max(start, span.start);
      const to = Math.min(end, span.end);
      if (to <= from) continue;

      const sourceFrom = span.sourceStart + (from - span.start);
      const part = await this.decode(
        track.id,
        track.file,
        sourceFrom,
        to - from
      );
      if (!part) continue;

      const gain = context.createGain();
      gain.gain.setValueCurveAtTime(
        musicGainCurve(track, from, to, this.music.context),
        from - start,
        to - from
      );
      gain.connect(context.destination);
      schedule(context, gain, part, from - start, to - from);
    }

    return context.startRendering();
  }

  private async decode(
    key: string,
    file: File,
    from: number,
    duration: number
  ): Promise<null | { buffer: AudioBuffer; offset: number }> {
    const sink = await this.sinkFor(key, file);
    if (!sink) return null;

    const pieces: AudioBuffer[] = [];
    let firstTimestamp = 0;
    for await (const { buffer, timestamp } of sink.buffers(
      from,
      from + duration
    )) {
      if (pieces.length === 0) firstTimestamp = timestamp;
      pieces.push(buffer);
    }
    if (pieces.length === 0) return null;

    const { numberOfChannels, sampleRate } = pieces[0];
    const total = pieces.reduce((sum, piece) => sum + piece.length, 0);
    const joined = new AudioBuffer({
      length: total,
      numberOfChannels,
      sampleRate,
    });
    for (let channel = 0; channel < numberOfChannels; channel++) {
      let position = 0;
      for (const piece of pieces) {
        const source = piece.getChannelData(
          Math.min(channel, piece.numberOfChannels - 1)
        );
        joined.copyToChannel(source, channel, position);
        position += piece.length;
      }
    }
    return { buffer: joined, offset: from - firstTimestamp };
  }

  private async sinkFor(
    key: string,
    file: File
  ): Promise<AudioBufferSink | null> {
    const cached = this.inputs.get(key);
    if (cached) return cached.sink;
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });
    const track = await input.getPrimaryAudioTrack();
    const sink = track ? new AudioBufferSink(track) : null;
    this.inputs.set(key, { input, sink });
    return sink;
  }
}

export function musicForExport(
  tracks: AudioTrack[],
  clipSegments: AudioSegment[],
  videoDuration: number
): MixMusic {
  return {
    context: {
      duckRanges: segmentRanges(clipSegments),
      videoDuration,
    },
    tracks: tracks.filter((track) => musicSpan(track, videoDuration) !== null),
  };
}

function schedule(
  context: BaseAudioContext,
  destination: AudioNode,
  part: { buffer: AudioBuffer; offset: number },
  when: number,
  sourceDuration: number,
  speed = 1
): void {
  const delay = Math.max(0, -part.offset);
  if (sourceDuration - delay <= 0) return;
  const node = context.createBufferSource();
  node.buffer = part.buffer;
  // The pitch follows the speed. The preview plays clips the same way.
  node.playbackRate.value = speed;
  node.connect(destination);
  node.start(
    when + delay / speed,
    Math.max(0, part.offset),
    sourceDuration - delay
  );
}
