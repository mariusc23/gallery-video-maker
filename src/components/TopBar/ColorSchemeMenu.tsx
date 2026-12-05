import { Monitor, Moon, Sun, SunMoon } from "lucide-react";

import {
  type ColorScheme,
  setColorScheme,
  useColorScheme,
} from "@/app/colorScheme";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const SCHEMES: { icon: typeof Sun; label: string; value: ColorScheme }[] = [
  { icon: Sun, label: "Light", value: "light" },
  { icon: Moon, label: "Dark", value: "dark" },
  { icon: Monitor, label: "System", value: "system" },
];

export function ColorSchemeMenu() {
  const scheme = useColorScheme((state) => state.scheme);
  const TriggerIcon =
    scheme === "system" ? SunMoon : scheme === "dark" ? Moon : Sun;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Appearance"
          size="icon-sm"
          title="Appearance"
          variant="ghost"
        >
          <TriggerIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          onValueChange={(value) => setColorScheme(value as ColorScheme)}
          value={scheme}
        >
          {SCHEMES.map(({ icon: Icon, label, value }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
