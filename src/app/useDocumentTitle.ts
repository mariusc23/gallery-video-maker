import { useEffect } from "react";

import { documentDisplayName, useDocumentStore } from "@/project/documentStore";
import { useGalleryStore } from "@/store/useGalleryStore";

const APP_NAME = "Gallery Video Maker";

export function useDocumentTitle(): void {
  const fileName = useDocumentStore((state) => state.fileName);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const exportPercentage = useDocumentStore((state) => state.exportPercentage);
  const hasPhotos = useGalleryStore(
    (state) => Object.keys(state.photos).length > 0
  );

  useEffect(() => {
    const hasDocument = hasPhotos || fileName !== null;
    const parts = [
      exportPercentage === null ? "" : `${Math.round(exportPercentage)}% · `,
      hasDocument && isDirty ? "• " : "",
      hasDocument ? `${documentDisplayName(fileName)} — ` : "",
      APP_NAME,
    ];
    document.title = parts.join("");
  }, [exportPercentage, fileName, hasPhotos, isDirty]);
}
