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

export type ReplaceAction = "load" | "new";

interface LoadConfirmDialogProps {
  action: ReplaceAction;
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
}

const COPY: Record<
  ReplaceAction,
  { confirm: string; description: string; title: string }
> = {
  load: {
    confirm: "Load Project",
    description:
      "Loading a project will replace all current media and slides. Any unsaved changes will be lost.",
    title: "Replace current project?",
  },
  new: {
    confirm: "Start new project",
    description:
      "A new project starts with no media, slides or music. Any unsaved changes will be lost, and you cannot undo this.",
    title: "Start a new project?",
  },
};

export function LoadConfirmDialog({
  action,
  onCancel,
  onConfirm,
  open,
}: LoadConfirmDialogProps) {
  const copy = COPY[action];
  return (
    <AlertDialog onOpenChange={(isOpen) => !isOpen && onCancel()} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              // The action closes the dialog through onOpenChange, which
              // calls onCancel. Stop that, so a confirm does not also cancel.
              event.preventDefault();
              onConfirm();
            }}
          >
            {copy.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
