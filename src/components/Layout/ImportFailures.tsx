import { Alert, AlertDescription } from "@mariusc23/react/alert";
import { Button } from "@mariusc23/react/button";
import { CircleAlert, X } from "lucide-react";

import { useWorkspace } from "@/app/workspace";

export function ImportFailures() {
  const failures = useWorkspace((state) => state.importFailures);
  if (failures.length === 0) return null;

  return (
    <div className="px-3 pt-3">
      <Alert variant="destructive">
        <CircleAlert />
        <AlertDescription className="pr-5 wrap-anywhere">
          Could not import {failures.join(", ")}
        </AlertDescription>
        <Button
          aria-label="Dismiss"
          className="absolute top-2.5 right-2.5"
          onClick={() => useWorkspace.setState({ importFailures: [] })}
          size="icon-xs"
          variant="ghost"
        >
          <X />
        </Button>
      </Alert>
    </div>
  );
}
