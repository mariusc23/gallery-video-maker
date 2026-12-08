import { CircleAlert, RotateCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isAutosaveSupported } from "@/project/autosave";

interface ErrorBoundaryProps {
  children: ReactNode;
  className?: string;
  name: string;
  resetKeys?: readonly unknown[];
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(
      `The ${this.props.name} stopped working`,
      error,
      info.componentStack
    );
  }

  componentDidUpdate(previous: ErrorBoundaryProps) {
    if (
      this.state.hasError &&
      !sameKeys(previous.resetKeys, this.props.resetKeys)
    ) {
      this.reset();
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <RegionFailure
        className={this.props.className}
        name={this.props.name}
        onRetry={this.reset}
      />
    );
  }

  reset = () => this.setState({ hasError: false });
}

function RegionFailure({
  className,
  name,
  onRetry,
}: {
  className?: string;
  name: string;
  onRetry: () => void;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-col items-center justify-center gap-3 overflow-auto p-6 text-center",
        className
      )}
      role="alert"
    >
      <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-full">
        <CircleAlert className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium">The {name} stopped working</p>
        <p className="text-muted-foreground text-xs">
          {isAutosaveSupported()
            ? "Your work is autosaved, so it is safe to reload."
            : "Save your project before you reload."}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={onRetry} size="sm">
          Try again
        </Button>
        <Button
          onClick={() => window.location.reload()}
          size="sm"
          variant="outline"
        >
          <RotateCw />
          Reload
        </Button>
      </div>
    </div>
  );
}

function sameKeys(
  previous: readonly unknown[] = [],
  next: readonly unknown[] = []
): boolean {
  return (
    previous.length === next.length &&
    previous.every((key, index) => Object.is(key, next[index]))
  );
}
