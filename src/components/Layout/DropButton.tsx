import type { ReactNode } from "react";

import { Spinner } from "@mariusc23/react/spinner";
import { dropzone } from "@mariusc23/recipes/dropzone";
import { cn } from "@mariusc23/recipes/utils";

interface DropButtonProps {
  className?: string;
  description: ReactNode;
  icon: ReactNode;
  isBusy?: boolean;
  onClick: () => void;
  title: ReactNode;
}

// The window takes every dropped file. Thus this only looks like a partake
// Dropzone, which would import the same files a second time.
export function DropButton({
  className,
  description,
  icon,
  isBusy,
  onClick,
  title,
}: DropButtonProps) {
  return (
    <button
      className={cn(
        dropzone.area,
        "focus-visible:border-ring focus-visible:ring-ring/40 w-full outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      disabled={isBusy}
      onClick={onClick}
      type="button"
    >
      <span className={dropzone.icon}>
        {isBusy ? <Spinner aria-hidden /> : icon}
      </span>
      <span className="font-medium">{title}</span>
      <span className={dropzone.description}>{description}</span>
    </button>
  );
}
