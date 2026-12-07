import type { AudioTrack } from "@/types";

let stopCurrent: (() => void) | null = null;

export function auditionRange(
  track: Pick<AudioTrack, "duration" | "trimEnd" | "trimStart">
): { end: number; start: number } {
  return { end: track.trimEnd ?? track.duration, start: track.trimStart };
}

export function startAudition(
  url: string,
  range: { end: number; start: number },
  onStop: () => void
): () => void {
  stopCurrent?.();
  const audio = new Audio(url);
  let frame = 0;
  let isStopped = false;

  const stop = () => {
    if (isStopped) return;
    isStopped = true;
    cancelAnimationFrame(frame);
    audio.pause();
    if (stopCurrent === stop) stopCurrent = null;
    onStop();
  };
  // The timeupdate event comes only a few times each second, which is too
  // late to stop at the trim end.
  const watchEnd = () => {
    if (audio.currentTime >= range.end) stop();
    else frame = requestAnimationFrame(watchEnd);
  };

  audio.addEventListener("ended", stop);
  audio.addEventListener("error", stop);
  audio.addEventListener(
    "loadedmetadata",
    () => {
      if (isStopped) return;
      audio.currentTime = range.start;
      audio.play().then(() => {
        if (!isStopped) frame = requestAnimationFrame(watchEnd);
      }, stop);
    },
    { once: true }
  );

  stopCurrent = stop;
  return stop;
}
