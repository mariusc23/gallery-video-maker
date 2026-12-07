import { create } from "zustand";

interface Toast {
  action?: ToastAction;
  id: number;
  message: string;
}

interface ToastAction {
  label: string;
  onClick: () => void;
}

const MAX_TOASTS = 3;
const SHOWN_MS = 4000;
// A toast with an action stays longer, so that there is time to use it.
const SHOWN_WITH_ACTION_MS = 8000;

export const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));
let nextId = 1;

export function dismissToast(id: number): void {
  useToasts.setState((state) => ({
    toasts: state.toasts.filter((toast) => toast.id !== id),
  }));
}

export function showToast(message: string, action?: ToastAction): number {
  const id = nextId++;
  useToasts.setState((state) => ({
    toasts: [...state.toasts.slice(1 - MAX_TOASTS), { action, id, message }],
  }));
  setTimeout(() => dismissToast(id), action ? SHOWN_WITH_ACTION_MS : SHOWN_MS);
  return id;
}
