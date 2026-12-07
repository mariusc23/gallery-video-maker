import { createContext, type ReactNode, use } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldProps {
  children: ReactNode;
  className?: string;
  htmlFor?: string;
  label: ReactNode;
  value?: ReactNode;
}

interface PanelProps {
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  subtitle?: ReactNode;
  title: ReactNode;
}

interface PanelSectionProps {
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  title?: ReactNode;
}

const HeaderEnd = createContext<ReactNode>(null);

export function Field({
  children,
  className,
  htmlFor,
  label,
  value,
}: FieldProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs" htmlFor={htmlFor}>
          {label}
        </Label>
        {value !== undefined && (
          <span className="text-muted-foreground text-xs tabular-nums">
            {value}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

export function Hint({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn("text-muted-foreground text-xs leading-relaxed", className)}
    >
      {children}
    </p>
  );
}

export function Panel({
  actions,
  children,
  footer,
  subtitle,
  title,
}: PanelProps) {
  const headerEnd = use(HeaderEnd);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm leading-tight font-semibold">
            {title}
          </h2>
          {subtitle && (
            <p className="text-muted-foreground truncate text-xs leading-tight">
              {subtitle}
            </p>
          )}
        </div>
        {actions}
        {headerEnd}
      </div>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {children}
      </div>
      {footer && <div className="bg-panel shrink-0 border-t p-3">{footer}</div>}
    </div>
  );
}

export function PanelHeaderEnd({
  children,
  content,
}: {
  children: ReactNode;
  content: ReactNode;
}) {
  return <HeaderEnd value={content}>{children}</HeaderEnd>;
}

export function PanelSection({
  action,
  children,
  className,
  title,
}: PanelSectionProps) {
  return (
    <section
      className={cn("space-y-3 border-b px-4 py-4 last:border-b-0", className)}
    >
      {(title || action) && (
        <div className="flex min-h-6 items-center justify-between gap-2">
          <h3 className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
            {title}
          </h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
