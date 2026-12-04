import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";

import type { Photo } from "@/types";

import type { AudioSegment } from "./exportTimeline";

export const MIX_CHANNELS = 2;
export const MIX_SAMPLE_RATE = 48_000;

export class AudioMixer {
  private inputs = new Map<string, { input: Input; sink: AudioBufferSink }>();
  private segments: AudioSegment[];

  constructor(segments: AudioSegment[]) {
    this.segments = segments;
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

      const sourceFrom = segment.sourceStart + (from - segment.timelineStart);
      const part = await this.decode(segment.photo, sourceFrom, to - from);
      if (!part) continue;

      const node = context.createBufferSource();
      node.buffer = part.buffer;
      node.connect(context.destination);
      const delay = Math.max(0, -part.offset);
      if (to - from - delay <= 0) continue;
      node.start(
        from - start + delay,
        Math.max(0, part.offset),
        to - from - delay
      );
    }

    return context.startRendering();
  }

  private async decode(
    photo: Photo,
    from: number,
    duration: number
  ): Promise<null | { buffer: AudioBuffer; offset: number }> {
    const sink = await this.sinkFor(photo);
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

  private async sinkFor(photo: Photo): Promise<AudioBufferSink | null> {
    const cached = this.inputs.get(photo.id);
    if (cached) return cached.sink;
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(photo.file),
    });
    const track = await input.getPrimaryAudioTrack();
    if (!track) {
      input.dispose();
      return null;
    }
    const sink = new AudioBufferSink(track);
    this.inputs.set(photo.id, { input, sink });
    return sink;
  }
}
