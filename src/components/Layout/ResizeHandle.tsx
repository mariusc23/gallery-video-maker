import { cn } from "@mariusc23/recipes/utils";
import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  type PaneSide,
  type PaneSize,
  type SeparatorOrientation,
  sizeAfterDrag,
  sizeAfterKey,
} from "@/app/panelSizes";

interface ResizeHandleProps {
  label: string;
  limits: PaneSize;
  onResize: (size: number) => void;
  orientation: SeparatorOrientation;
  pane: RefObject<HTMLElement | null>;
  side: PaneSide;
  size: number;
}

export function ResizeHandle({
  label,
  limits,
  onResize,
  orientation,
  pane,
  side,
  size,
}: ResizeHandleProps) {
  const [shownSize, setShownSize] = useState(size);
  const [isDragging, setIsDragging] = useState(false);
  const drag = useRef<null | { origin: number; start: number }>(null);
  const isVertical = orientation === "vertical";

  useEffect(() => {
    const element = pane.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setShownSize(measure(element, orientation))
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [orientation, pane]);

  // In a narrow window CSS can make the pane smaller than its stored size.
  // Thus a drag or a key press starts from the size on the screen.
  const currentSize = () =>
    pane.current ? measure(pane.current, orientation) : size;

  const pointerPosition = (event: PointerEvent) =>
    isVertical ? event.clientX : event.clientY;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { origin: pointerPosition(event), start: currentSize() };
    setIsDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onResize(
      sizeAfterDrag({
        delta: pointerPosition(event) - drag.current.origin,
        limits,
        side,
        start: drag.current.start,
      })
    );
  };

  const endDrag = () => {
    drag.current = null;
    setIsDragging(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = sizeAfterKey({
      key: event.key,
      limits,
      orientation,
      shiftKey: event.shiftKey,
      side,
      size: currentSize(),
    });
    if (next === null) return;
    event.preventDefault();
    onResize(next);
  };

  return (
    <div
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemax={limits.max}
      aria-valuemin={limits.min}
      aria-valuenow={shownSize}
      className={cn(
        "group relative z-10 shrink-0 touch-none outline-none",
        isVertical
          ? "-mx-1 w-2 cursor-col-resize"
          : "-my-1 h-2 cursor-row-resize"
      )}
      data-dragging={isDragging || undefined}
      onDoubleClick={() => onResize(limits.default)}
      onKeyDown={handleKeyDown}
      onLostPointerCapture={endDrag}
      onPointerCancel={endDrag}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      role="separator"
      tabIndex={0}
      title={`${label} (double-click to reset)`}
    >
      <div
        className={cn(
          "group-hover:bg-ring/50 group-focus-visible:bg-ring group-data-dragging:bg-ring absolute transition-colors",
          isVertical
            ? "inset-y-0 left-1/2 w-0.5 -translate-x-1/2"
            : "inset-x-0 top-1/2 h-0.5 -translate-y-1/2"
        )}
      />
    </div>
  );
}

function measure(element: HTMLElement, orientation: SeparatorOrientation) {
  const box = element.getBoundingClientRect();
  return Math.round(orientation === "vertical" ? box.width : box.height);
}
