import { toast } from "@mariusc23/react/toast";

interface ToastAction {
  label: string;
  onClick: () => void;
}

const SHOWN_MS = 4000;
// A toast with an action stays longer, so that there is time to use it.
const SHOWN_WITH_ACTION_MS = 8000;

export function showToast(title: string, action?: ToastAction): string {
  const id = toast.add({
    actionProps: action && {
      children: action.label,
      onClick: () => {
        toast.close(id);
        action.onClick();
      },
    },
    timeout: action ? SHOWN_WITH_ACTION_MS : SHOWN_MS,
    title,
  });
  return id;
}
