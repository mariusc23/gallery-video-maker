export async function scratchFileSizes(parent: string): Promise<number[]> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(parent, { create: true });
  const sizes: number[] = [];
  for await (const exportDir of dir.values()) {
    if (exportDir.kind !== "directory") continue;
    for await (const file of (
      exportDir as FileSystemDirectoryHandle
    ).values()) {
      sizes.push((await (file as FileSystemFileHandle).getFile()).size);
    }
  }
  return sizes;
}
