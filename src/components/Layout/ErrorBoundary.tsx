import { Button } from "@mariusc23/react/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@mariusc23/react/empty";
import { cn } from "@mariusc23/recipes/utils";
import { CircleAlert, RotateCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";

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
    <Empty
      className={cn("min-h-0 flex-initial overflow-auto md:p-6", className)}
      role="alert"
    >
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleAlert />
        </EmptyMedia>
        <EmptyTitle>The {name} stopped working</EmptyTitle>
        <EmptyDescription>
          {isAutosaveSupported()
            ? "Your work is autosaved, so it is safe to reload."
            : "Save your project before you reload."}
        </EmptyDescription>
      </EmptyHeader>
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
    </Empty>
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
