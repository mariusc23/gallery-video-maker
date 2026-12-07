import { showToast } from "@/app/toasts";
import { lastChange, undoChange } from "@/store/history";

// The Undo button undoes only the change that the toast is about. After a
// newer change, it would undo that one instead.
export function notifyChange(message: string): number {
  const change = lastChange();
  if (!change) return showToast(message);
  return showToast(message, {
    label: "Undo",
    onClick: () => {
      if (!undoChange(change)) {
        showToast(
          "Newer changes came after this one. Use Undo in the top bar."
        );
      }
    },
  });
}

// Shows the toast only when the action made a change, so an action that
// changes nothing does not offer an Undo of an older change.
export function withUndoToast(action: () => void, message: () => string): void {
  const before = lastChange();
  action();
  if (lastChange() !== before) notifyChange(message());
}
