export interface GridWindow {
  endRow: number;
  startRow: number;
}

export function gridWindow({
  columns,
  count,
  overscan,
  rowHeight,
  viewBottom,
  viewTop,
}: {
  columns: number;
  count: number;
  overscan: number;
  rowHeight: number;
  viewBottom: number;
  viewTop: number;
}): GridWindow {
  const rows = Math.ceil(count / columns);
  if (rowHeight <= 0 || rows === 0) return { endRow: 0, startRow: 0 };
  const first = Math.floor(viewTop / rowHeight) - overscan;
  const last = Math.ceil(viewBottom / rowHeight) + overscan;
  return {
    endRow: Math.min(rows, Math.max(0, last)),
    startRow: Math.min(rows, Math.max(0, first)),
  };
}
