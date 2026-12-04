import { PROJECT_FILE_EXTENSION } from "./types";

const PROJECT_FILE_TYPES: FilePickerAcceptType[] = [
  {
    accept: { "application/x-gallery-project": [PROJECT_FILE_EXTENSION] },
    description: "Gallery Video project",
  },
];

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function ensureWritePermission(
  handle: FileSystemFileHandle
): Promise<boolean> {
  const descriptor = { mode: "readwrite" } as const;
  if ((await handle.queryPermission(descriptor)) === "granted") return true;
  return (await handle.requestPermission(descriptor)) === "granted";
}

export async function pickProjectSaveLocation(
  suggestedName: string
): Promise<FileSystemFileHandle | null> {
  try {
    return await window.showSaveFilePicker!({
      id: "gallery-project",
      suggestedName,
      types: PROJECT_FILE_TYPES,
    });
  } catch (error) {
    if (isAbort(error)) return null;
    throw error;
  }
}

export async function pickProjectToOpen(): Promise<FileSystemFileHandle | null> {
  try {
    const [handle] = await window.showOpenFilePicker!({
      id: "gallery-project",
      types: PROJECT_FILE_TYPES,
    });
    return handle ?? null;
  } catch (error) {
    if (isAbort(error)) return null;
    throw error;
  }
}

export function supportsFilePickers(): boolean {
  return (
    typeof window.showSaveFilePicker === "function" &&
    typeof window.showOpenFilePicker === "function"
  );
}

export async function writeBlob(
  handle: FileSystemFileHandle,
  blob: Blob
): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
