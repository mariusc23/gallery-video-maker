import {
  FieldDescription,
  FieldLabel,
  Field as FieldRoot,
} from "@mariusc23/react/field";
import { Switch } from "@mariusc23/react/switch";
import { field } from "@mariusc23/recipes/field";
import { label as labelRecipe } from "@mariusc23/recipes/label";
import { cn } from "@mariusc23/recipes/utils";
import { createContext, type ReactNode, use } from "react";

interface FieldProps {
  children: ReactNode;
  className?: string;
  label: ReactNode;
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

interface SwitchFieldProps {
  checked: boolean;
  disabled?: boolean;
  hint?: ReactNode;
  label: ReactNode;
  onChange: () => void;
}

const HeaderEnd = createContext<ReactNode>(null);

export function Field({ children, className, label }: FieldProps) {
  return (
    <FieldRoot className={className}>
      <FieldLabel>{label}</FieldLabel>
      {children}
    </FieldRoot>
  );
}

// A Field names one control. Use this for content with several controls, or
// for a control that has its own name.
export function FieldGroup({
  children,
  className,
  label,
  value,
}: FieldProps & { value?: ReactNode }) {
  return (
    <div className={cn(field.root, className)}>
      <div className="flex items-baseline justify-between gap-2">
        <span className={labelRecipe}>{label}</span>
        {value !== undefined && (
          <span className="text-muted-foreground text-right text-sm tabular-nums">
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
      {footer && <div className="shrink-0 border-t p-3">{footer}</div>}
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
      className={cn("space-y-4 border-b px-4 py-4 last:border-b-0", className)}
    >
      {(title || action) && (
        <div className="flex min-h-6 items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function SwitchField({
  checked,
  disabled,
  hint,
  label,
  onChange,
}: SwitchFieldProps) {
  return (
    <FieldRoot disabled={disabled}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel>{label}</FieldLabel>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
      {hint && (
        <FieldDescription className="text-xs leading-relaxed">
          {hint}
        </FieldDescription>
      )}
    </FieldRoot>
  );
}
