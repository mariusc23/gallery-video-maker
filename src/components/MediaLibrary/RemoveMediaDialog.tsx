import {
  cancelMediaRemoval,
  confirmMediaRemoval,
  slidesUsing,
  useMediaRemoval,
} from "@/app/mediaRemoval";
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
import { buttonVariants } from "@/components/ui/button";

export function RemoveMediaDialog() {
  const pending = useMediaRemoval((state) => state.pending);
  const count = pending?.length ?? 0;
  const slideCount = pending ? slidesUsing(pending) : 0;

  return (
    <AlertDialog
      onOpenChange={(isOpen) => !isOpen && cancelMediaRemoval()}
      open={pending !== null}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Remove {count === 1 ? "this item" : `${count} items`} from the
            library?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {slideCount === 1 ? "1 slide uses" : `${slideCount} slides use`}{" "}
            {count === 1 ? "it" : "them"}. The media also goes from those
            slides, and a slide with nothing left on it is deleted. You can undo
            this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: "destructive" })}
            onClick={confirmMediaRemoval}
          >
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
