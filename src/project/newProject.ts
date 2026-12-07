import { setMediaSelection } from "@/app/workspace";
import { replaceDocument } from "@/store/history";

import { useDocumentStore } from "./documentStore";

export function startNewProject(): void {
  replaceDocument({ photos: {}, slides: [] });
  setMediaSelection([]);
  useDocumentStore.getState().markOpened(null, null);
}
