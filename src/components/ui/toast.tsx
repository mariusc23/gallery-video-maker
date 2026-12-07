import { X } from "lucide-react";

import { dismissToast, useToasts } from "@/app/toasts";
import { Button } from "@/components/ui/button";

export function Toaster() {
  const toasts = useToasts((state) => state.toasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed top-14 left-1/2 z-50 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-2"
      role="status"
    >
      {toasts.map((toast) => (
        <div
          className="bg-foreground text-background pointer-events-auto flex items-center gap-1 rounded-lg py-1.5 pr-1.5 pl-3 text-sm shadow-lg"
          key={toast.id}
        >
          <span className="mr-2">{toast.message}</span>
          {toast.action && (
            <Button
              className="text-background hover:bg-background/15 hover:text-background h-7 px-2"
              onClick={() => {
                dismissToast(toast.id);
                toast.action!.onClick();
              }}
              size="sm"
              variant="ghost"
            >
              {toast.action.label}
            </Button>
          )}
          <Button
            aria-label="Dismiss"
            className="text-background/70 hover:bg-background/15 hover:text-background size-7"
            onClick={() => dismissToast(toast.id)}
            size="icon-sm"
            variant="ghost"
          >
            <X />
          </Button>
        </div>
      ))}
    </div>
  );
}
