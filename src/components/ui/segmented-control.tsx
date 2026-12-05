import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  icon?: ReactNode;
  label: string;
  title?: string;
  value: T;
}

interface SegmentedControlProps<T extends string> {
  "aria-label"?: string;
  className?: string;
  disabled?: boolean;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  value: null | T;
}

export function SegmentedControl<T extends string>({
  "aria-label": ariaLabel,
  className,
  disabled,
  onChange,
  options,
  value,
}: SegmentedControlProps<T>) {
  return (
    <div
      aria-label={ariaLabel}
      className={cn(
        "bg-muted flex h-8 w-full items-stretch gap-0.5 rounded-md p-0.5",
        disabled && "pointer-events-none opacity-50",
        className
      )}
      role="group"
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            aria-pressed={isActive}
            className={cn(
              "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[5px] px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 [&_svg]:size-3.5 [&_svg]:shrink-0",
              isActive &&
                "bg-background text-foreground shadow-sm dark:bg-white/12"
            )}
            disabled={disabled}
            key={option.value}
            onClick={() => onChange(option.value)}
            title={option.title}
            type="button"
          >
            {option.icon}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
