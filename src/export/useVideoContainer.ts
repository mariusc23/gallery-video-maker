import { useEffect, useState } from "react";

import type { ExportOptions } from "./types";

import { probeVideoContainer, type VideoContainer } from "./WebCodecsExporter";

type ContainerQuery = Pick<
  ExportOptions,
  "aspectRatio" | "fps" | "maxBitrate" | "resolution"
>;

// The save picker must open in the click, before any await, so the container
// that names the file must be known before the click. Undefined means that
// the probe for these settings has not finished.
export function useVideoContainer(
  query: ContainerQuery | null
): null | undefined | VideoContainer {
  const key = query ? JSON.stringify(query) : null;
  const [probed, setProbed] = useState<null | {
    container: null | VideoContainer;
    key: string;
  }>(null);

  useEffect(() => {
    if (!key) return;
    let current = true;
    probeVideoContainer(JSON.parse(key) as ContainerQuery)
      .catch(() => null)
      .then((container) => {
        if (current) setProbed({ container, key });
      });
    return () => {
      current = false;
    };
  }, [key]);

  return probed && probed.key === key ? probed.container : undefined;
}
