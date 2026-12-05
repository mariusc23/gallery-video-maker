import { useEffect } from "react";

import { documentDisplayName, useDocumentStore } from "@/project/documentStore";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

const APP_NAME = "Gallery Video Maker";

export function useDocumentTitle(): void {
  const fileName = useDocumentStore((state) => state.fileName);
  const isDirty = useDocumentStore((state) => state.isDirty);
  const exportPercentage = useDocumentStore((state) => state.exportPercentage);
  const hasWork = useGalleryStore(hasContent);

  useEffect(() => {
    const hasDocument = hasWork || fileName !== null;
    const parts = [
      exportPercentage === null ? "" : `${Math.round(exportPercentage)}% · `,
      hasDocument && isDirty ? "• " : "",
      hasDocument ? `${documentDisplayName(fileName)} — ` : "",
      APP_NAME,
    ];
    document.title = parts.join("");
  }, [exportPercentage, fileName, hasWork, isDirty]);
}
