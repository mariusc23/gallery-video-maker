import { useRef } from "react";

export function useFilePicker(
  accept: string,
  onFiles: (files: File[]) => void
): { input: React.ReactNode; open: () => void } {
  const inputRef = useRef<HTMLInputElement>(null);
  const input = (
    <input
      accept={accept}
      className="hidden"
      multiple
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (files.length > 0) onFiles(files);
      }}
      ref={inputRef}
      type="file"
    />
  );
  return { input, open: () => inputRef.current?.click() };
}
