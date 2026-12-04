import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useDocumentStore } from "@/project/documentStore";
import { useGalleryStore } from "@/store/useGalleryStore";

export function UpdateButton() {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();
  const hasWork = useGalleryStore(
    (state) => Object.keys(state.photos).length > 0
  );
  const isAutosaveCurrent = useDocumentStore(
    (state) => state.isAutosaveCurrent
  );

  if (!needRefresh) return null;

  const update = () => updateServiceWorker(true);

  return (
    <>
      <Button
        onClick={() =>
          hasWork && !isAutosaveCurrent ? setIsConfirmOpen(true) : update()
        }
        size="sm"
        variant="secondary"
      >
        <RefreshCw className="mr-2 h-4 w-4" />
        Update
      </Button>
      <AlertDialog onOpenChange={setIsConfirmOpen} open={isConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update and reload?</AlertDialogTitle>
            <AlertDialogDescription>
              A new version is available. Reloading clears the current photos
              and slides, so save your project first if you want to keep it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction onClick={update}>Reload</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
