export const MEDIA_DRAG_TYPE = "application/x-gallery-media";

export function readDraggedMedia(dataTransfer: DataTransfer): string[] {
  const raw = dataTransfer.getData(MEDIA_DRAG_TYPE);
  if (!raw) return [];
  const ids: unknown = JSON.parse(raw);
  return Array.isArray(ids)
    ? ids.filter((id): id is string => typeof id === "string")
    : [];
}
