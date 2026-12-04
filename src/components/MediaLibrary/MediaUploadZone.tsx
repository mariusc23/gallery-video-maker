import { Loader2, Upload } from "lucide-react";
import { useRef, useState } from "react";

import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";
import { isMediaFile } from "@/utils/videoUtils";

interface MediaUploadZoneProps {
  onPhotosUploaded?: (photoIds: string[]) => void;
}

export function MediaUploadZone({ onPhotosUploaded }: MediaUploadZoneProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const addPhotos = useGalleryStore((state) => state.addPhotos);
  const uploadProgress = useGalleryStore((state) => state.uploadProgress);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    const files = Array.from(e.dataTransfer.files).filter(isMediaFile);

    if (files.length > 0) {
      const newPhotoIds = await addPhotos(files);
      onPhotosUploaded?.(newPhotoIds);
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newPhotoIds = await addPhotos(Array.from(files));
      onPhotosUploaded?.(newPhotoIds);
      // Reset input so the same files can be selected again if needed
      e.target.value = "";
    }
  };

  const handleClick = () => {
    inputRef.current?.click();
  };

  return (
    <div
      className={cn(
        "cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors",
        isDragActive
          ? "border-primary bg-primary/10"
          : "border-muted-foreground/25 hover:border-muted-foreground/50"
      )}
      onClick={handleClick}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input
        accept="image/*,video/*,.mov,.m4v,.mkv"
        className="hidden"
        multiple
        onChange={handleFileInput}
        ref={inputRef}
        type="file"
      />
      {uploadProgress ? (
        <>
          <Loader2 className="text-muted-foreground mx-auto mb-4 h-12 w-12 animate-spin" />
          <p className="mb-3 text-sm font-medium">
            Processing {uploadProgress.completed} of {uploadProgress.total}{" "}
            files...
          </p>
          <Progress
            className="mx-auto w-48"
            value={Math.round(
              (uploadProgress.completed / uploadProgress.total) * 100
            )}
          />
        </>
      ) : (
        <>
          <Upload className="text-muted-foreground mx-auto mb-4 h-12 w-12" />
          {isDragActive ? (
            <p className="text-sm font-medium">Drop photos and videos here</p>
          ) : (
            <>
              <p className="mb-1 text-sm font-medium">
                Drag photos and videos here, or click to choose
              </p>
              <p className="text-muted-foreground text-xs">
                JPG, PNG, GIF, WebP photos · MP4, MOV, WebM videos
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
