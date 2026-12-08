export function hasRoomFor(
  estimate: StorageEstimate | undefined,
  bytes: number
): boolean {
  if (bytes <= 0) return true;
  const { quota, usage } = estimate ?? {};
  if (quota === undefined || usage === undefined) return true;
  return quota - usage >= bytes;
}

export function isQuotaExceeded(error: unknown): boolean {
  return error instanceof DOMException && error.name === "QuotaExceededError";
}
