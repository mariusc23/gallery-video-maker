import { useEffect, useState } from "react";

import { loadPlaceLookup, type PlaceLookup } from "@/utils/places";

export interface PlaceLookupState {
  failed: boolean;
  lookup?: PlaceLookup;
}

// The place list is large, so it loads only once a feature asks for it.
export function usePlaceLookup(enabled: boolean): PlaceLookupState {
  const [state, setState] = useState<PlaceLookupState>({ failed: false });

  useEffect(() => {
    if (!enabled || state.lookup) return;
    let cancelled = false;
    loadPlaceLookup().then(
      (lookup) => {
        if (!cancelled) setState({ failed: false, lookup });
      },
      (error: unknown) => {
        console.warn("Could not load place names", error);
        if (!cancelled) setState({ failed: true });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [enabled, state.lookup]);

  return state;
}
