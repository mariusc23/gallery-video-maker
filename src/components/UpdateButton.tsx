import { confirm } from "@mariusc23/react/alert-dialog";
import { Button } from "@mariusc23/react/button";
import { RefreshCw } from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";

import { useDocumentStore } from "@/project/documentStore";
import { hasContent } from "@/store/history";
import { useGalleryStore } from "@/store/useGalleryStore";

export function UpdateButton() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  const hasWork = useGalleryStore(hasContent);
  const isAutosaveCurrent = useDocumentStore(
    (state) => state.isAutosaveCurrent
  );

  if (!needRefresh) return null;

  const update = async () => {
    if (hasWork && !isAutosaveCurrent) {
      const confirmed = await confirm({
        cancelLabel: "Not now",
        confirmLabel: "Reload",
        description:
          "A new version is available. Reloading clears the current media and slides, so save your project first if you want to keep it.",
        destructive: true,
        title: "Update and reload?",
      });
      if (!confirmed) return;
    }
    await updateServiceWorker(true);
  };

  return (
    <Button onClick={() => void update()} size="sm" variant="secondary">
      <RefreshCw />
      <span className="max-sm:sr-only">Update</span>
    </Button>
  );
}
