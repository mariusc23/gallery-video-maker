import { useId } from "react";

import { Label } from "@/components/ui/label";

interface ColorFieldProps {
  children?: React.ReactNode;
  label: string;
  onChange: (color: string) => void;
  value: string;
}

export function ColorField({
  children,
  label,
  onChange,
  value,
}: ColorFieldProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-2">
      <Label className="text-xs" htmlFor={id}>
        {label}
      </Label>
      <div className="flex items-center gap-2">
        {children}
        <input
          className="border-input h-7 w-10 cursor-pointer rounded-md border bg-transparent p-0.5"
          id={id}
          onChange={(e) => onChange(e.target.value)}
          type="color"
          value={value}
        />
      </div>
    </div>
  );
}
