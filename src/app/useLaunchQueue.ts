import { useEffect } from "react";

export function useLaunchQueue(
  onLaunch: (handles: readonly FileSystemFileHandle[]) => void
): void {
  useEffect(() => {
    window.launchQueue?.setConsumer(({ files }) => {
      if (files.length > 0) onLaunch(files);
    });
  }, [onLaunch]);
}
