import { Label } from "@mariusc23/react/label";
import { input } from "@mariusc23/recipes/input";
import { cn } from "@mariusc23/recipes/utils";
import { useId } from "react";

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
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        {children}
        <input
          className={cn(input, "h-7 w-10 cursor-pointer p-0.5")}
          id={id}
          onChange={(e) => onChange(e.target.value)}
          type="color"
          value={value}
        />
      </div>
    </div>
  );
}
