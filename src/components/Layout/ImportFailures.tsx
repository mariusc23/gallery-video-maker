import { CircleAlert, X } from "lucide-react";

import { useWorkspace } from "@/app/workspace";

export function ImportFailures() {
  const failures = useWorkspace((state) => state.importFailures);
  if (failures.length === 0) return null;

  return (
    <div className="border-destructive/30 bg-destructive/10 text-destructive mx-3 mt-3 flex items-start gap-2 rounded-md border p-2 text-xs">
      <CircleAlert className="mt-px size-3.5 shrink-0" />
      <p className="min-w-0 flex-1 break-words">
        Could not import {failures.join(", ")}
      </p>
      <button
        aria-label="Dismiss"
        className="hover:bg-destructive/15 -m-0.5 rounded p-0.5"
        onClick={() => useWorkspace.setState({ importFailures: [] })}
        type="button"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
