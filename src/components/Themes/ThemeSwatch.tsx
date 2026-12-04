import type { Theme } from "@/data/themes";

import { cn } from "@/lib/utils";

const SWATCH_HEIGHT = 56;

export function ThemeSwatch({
  aspect,
  className,
  theme,
}: {
  aspect: number;
  className?: string;
  theme: Theme;
}) {
  const { captionStyle } = theme;
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-end justify-center overflow-hidden rounded border",
        className
      )}
      style={{
        backgroundColor: theme.backgroundColor,
        height: SWATCH_HEIGHT,
        width: Math.round(SWATCH_HEIGHT * aspect),
      }}
    >
      <div
        className="absolute inset-[18%] rounded-sm opacity-80"
        style={{ backgroundColor: theme.accentColor }}
      />
      <span
        className="relative mb-1 text-xs leading-none font-semibold"
        style={{
          color: captionStyle.color,
          fontFamily: captionStyle.fontFamily,
          textShadow: captionStyle.shadow
            ? "0 1px 2px rgba(0, 0, 0, 0.8)"
            : undefined,
        }}
      >
        Aa
      </span>
    </div>
  );
}
