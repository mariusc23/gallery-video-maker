import {
  SegmentedControl,
  SegmentedControlItem,
} from "@mariusc23/react/segmented-control";

export interface SwitchOption<T extends string> {
  label: string;
  title?: string;
  value: T;
}

interface OptionSwitchProps<T extends string> {
  "aria-label": string;
  disabled?: boolean;
  onChange: (value: T) => void;
  options: SwitchOption<T>[];
  value: null | T;
}

export function OptionSwitch<T extends string>({
  onChange,
  options,
  value,
  ...props
}: OptionSwitchProps<T>) {
  return (
    <SegmentedControl
      className="flex w-full"
      onValueChange={(next) => onChange(next as T)}
      size="sm"
      value={value ?? ""}
      {...props}
    >
      {options.map((option) => (
        <SegmentedControlItem
          className="min-w-0 flex-1 px-1"
          key={option.value}
          title={option.title}
          value={option.value}
        >
          <span className="truncate">{option.label}</span>
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
