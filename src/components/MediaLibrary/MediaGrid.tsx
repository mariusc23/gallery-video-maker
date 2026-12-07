import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { gridWindow, type GridWindow } from "./gridWindow";

const GAP = 6;
const PADDING = 12;
const OVERSCAN_ROWS = 3;

interface MediaGridProps<Item> {
  columns?: number;
  items: Item[];
  renderItem: (item: Item) => ReactNode;
}

// Renders only the rows near the view of the scrolling panel, so a library
// of thousands of items opens and scrolls at the cost of a few rows.
export function MediaGrid<Item>({
  columns = 3,
  items,
  renderItem,
}: MediaGridProps<Item>) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [rowHeight, setRowHeight] = useState(0);
  const [shown, setShown] = useState<GridWindow>({ endRow: 0, startRow: 0 });
  const count = items.length;

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const scroller = grid && scrollParent(grid);
    if (!grid || !scroller) return;
    const measure = () => {
      const width = grid.clientWidth - 2 * PADDING;
      const nextRowHeight = (width - (columns - 1) * GAP) / columns + GAP;
      const top =
        grid.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop +
        PADDING;
      const next = gridWindow({
        columns,
        count,
        overscan: OVERSCAN_ROWS,
        rowHeight: nextRowHeight,
        viewBottom: scroller.scrollTop + scroller.clientHeight - top,
        viewTop: scroller.scrollTop - top,
      });
      setRowHeight(nextRowHeight);
      setShown((current) =>
        current.startRow === next.startRow && current.endRow === next.endRow
          ? current
          : next
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    observer.observe(scroller);
    scroller.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", measure);
    };
  }, [columns, count]);

  const rows = Math.ceil(count / columns);
  const height = rows > 0 ? 2 * PADDING + rows * rowHeight - GAP : 0;

  return (
    <div className="px-3" ref={gridRef} style={{ height }}>
      <div
        className="grid gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          transform: `translateY(${PADDING + shown.startRow * rowHeight}px)`,
        }}
      >
        {items
          .slice(shown.startRow * columns, shown.endRow * columns)
          .map(renderItem)}
      </div>
    </div>
  );
}

function scrollParent(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}
