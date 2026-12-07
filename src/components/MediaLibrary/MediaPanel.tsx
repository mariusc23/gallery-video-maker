import { ImagePlus, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { AspectRatioId } from "@/types";

import { MEDIA_DRAG_TYPE } from "@/app/dragTypes";
import { importFiles, MEDIA_FILE_ACCEPT } from "@/app/importFiles";
import { isTextEntry } from "@/app/keys";
import { requestMediaRemoval } from "@/app/mediaRemoval";
import { withUndoToast } from "@/app/notify";
import { focusFirstSlideFrom } from "@/app/slideNavigation";
import { useFilePicker } from "@/app/useFilePicker";
import { setMediaSelection, useWorkspace } from "@/app/workspace";
import { ImportFailures } from "@/components/Layout/ImportFailures";
import { Hint, Panel } from "@/components/Layout/Panel";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { layoutsForAspect } from "@/data/layouts";
import { useGalleryStore } from "@/store/useGalleryStore";
import { ALL_MEDIA, filterMedia, type MediaQuery } from "@/utils/mediaFilter";

import { MediaFilterBar } from "./MediaFilterBar";
import { MediaGrid } from "./MediaGrid";
import { MediaItem } from "./MediaItem";
import { MediaLibraryTools } from "./MediaLibraryTools";
import { RemoveMediaDialog } from "./RemoveMediaDialog";

const AUTO_LAYOUT_HINTS: Record<AspectRatioId, string> = {
  "1:1":
    "Videos get their own slide, photos of the same orientation are paired.",
  "9:16":
    "Videos and portrait photos get their own slide, landscape photos are stacked in pairs.",
  "16:9":
    "Videos and landscape photos get their own slide, portrait photos are paired side by side.",
};

export function MediaPanel() {
  const photos = useGalleryStore((state) => state.photos);
  const slides = useGalleryStore((state) => state.slides);
  const uploadProgress = useGalleryStore((state) => state.uploadProgress);
  const selection = useWorkspace((state) => state.mediaSelection);
  const photoList = useMemo(() => Object.values(photos), [photos]);
  const usedIds = useMemo(
    () => new Set(slides.flatMap((slide) => slide.photoIds)),
    [slides]
  );
  const [query, setQuery] = useState<MediaQuery>(ALL_MEDIA);
  const shownList = useMemo(
    () => filterMedia(photoList, query, usedIds),
    [photoList, query, usedIds]
  );
  const shownIdsRef = useRef<string[]>([]);
  useLayoutEffect(() => {
    shownIdsRef.current = shownList.map((photo) => photo.id);
  }, [shownList]);
  const anchorRef = useRef<null | string>(null);
  const picker = useFilePicker(MEDIA_FILE_ACCEPT, (files) => {
    void importFiles(files);
  });

  const handleToggle = useCallback(
    (photoId: string, event: React.KeyboardEvent | React.MouseEvent) => {
      const current = useWorkspace.getState().mediaSelection;
      const next = new Set(current);
      const anchor = anchorRef.current;
      if (event.shiftKey && anchor) {
        event.preventDefault();
        const ids = shownIdsRef.current;
        const from = ids.indexOf(anchor);
        const to = ids.indexOf(photoId);
        if (from !== -1 && to !== -1) {
          for (const id of ids.slice(
            Math.min(from, to),
            Math.max(from, to) + 1
          )) {
            next.add(id);
          }
        }
      } else if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      anchorRef.current = photoId;
      setMediaSelection(next);
    },
    []
  );

  const handleDragStart = useCallback(
    (photoId: string, event: React.DragEvent) => {
      const current = useWorkspace.getState().mediaSelection;
      const ids = current.has(photoId)
        ? shownIdsRef.current.filter((id) => current.has(id))
        : [photoId];
      event.dataTransfer.effectAllowed = "copy";
      event.dataTransfer.setData(MEDIA_DRAG_TYPE, JSON.stringify(ids));
    },
    []
  );

  const progressPercent = uploadProgress
    ? Math.round((uploadProgress.completed / uploadProgress.total) * 100)
    : 0;

  return (
    <div
      className="h-full outline-none"
      onKeyDown={(event) => handleMediaKeys(event, shownIdsRef.current)}
      tabIndex={-1}
    >
      <Panel
        actions={
          <Button onClick={picker.open} size="sm" variant="outline">
            <Plus />
            Add
          </Button>
        }
        footer={
          photoList.length > 0 &&
          (selection.size > 0 ? (
            <SelectionActions />
          ) : (
            <div className="flex items-center justify-between gap-2">
              <Hint>Select media to make slides, or drag it onto a slide.</Hint>
              <Button
                className="shrink-0"
                onClick={() =>
                  setMediaSelection(shownList.map((photo) => photo.id))
                }
                size="sm"
                variant="ghost"
              >
                Select all
              </Button>
            </div>
          ))
        }
        subtitle={
          photoList.length > 0 &&
          `${photoList.length} ${photoList.length === 1 ? "item" : "items"}${
            selection.size > 0 ? ` · ${selection.size} selected` : ""
          }`
        }
        title="Media"
      >
        {picker.input}
        <ImportFailures />

        {uploadProgress && (
          <div className="space-y-2 px-4 pt-3">
            <div className="text-muted-foreground flex items-center gap-2 text-xs">
              <LoaderCircle className="size-3.5 animate-spin" />
              Importing {uploadProgress.completed} of {uploadProgress.total}
            </div>
            <Progress className="h-1" value={progressPercent} />
          </div>
        )}

        {photoList.length === 0 ? (
          !uploadProgress && (
            <div className="text-muted-foreground flex flex-col items-center gap-2 px-6 py-10 text-center">
              <ImagePlus className="size-6" strokeWidth={1.5} />
              <p className="text-foreground text-sm font-medium">
                No media yet
              </p>
              <p className="text-xs">
                Click Add, or drop photos and videos anywhere in the window.
              </p>
            </div>
          )
        ) : (
          <>
            <div className="space-y-2 px-3 pt-3">
              <MediaFilterBar
                onChange={setQuery}
                query={query}
                shownCount={shownList.length}
                totalCount={photoList.length}
              />
              <MediaLibraryTools
                onArranged={() => setMediaSelection([])}
                photoIds={photoList.map((photo) => photo.id)}
                selectedPhotoIds={selection}
              />
            </div>
            <MediaGrid
              items={shownList}
              renderItem={(photo) => (
                <MediaItem
                  isSelected={selection.has(photo.id)}
                  isUsed={usedIds.has(photo.id)}
                  key={photo.id}
                  onDragStart={handleDragStart}
                  onToggle={handleToggle}
                  photo={photo}
                />
              )}
            />
          </>
        )}
      </Panel>
      <RemoveMediaDialog />
    </div>
  );
}

// Inside the media panel, Cmd/Ctrl+A, Delete and Esc act on the media and not on
// the slides. The window shortcuts skip events that are already handled.
// Events from menus that the panel opens in a portal also come here, so
// the target must be in the panel itself.
function handleMediaKeys(event: React.KeyboardEvent, shownIds: string[]) {
  if (
    !event.currentTarget.contains(event.target as Node) ||
    isTextEntry(event.target)
  ) {
    return;
  }
  if (event.key === "Escape") {
    if (useWorkspace.getState().mediaSelection.size === 0) return;
    event.preventDefault();
    setMediaSelection([]);
    return;
  }
  if (
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    event.key.toLowerCase() === "a"
  ) {
    event.preventDefault();
    setMediaSelection(shownIds);
    return;
  }
  if (event.key === "Delete" || event.key === "Backspace") {
    const selection = useWorkspace.getState().mediaSelection;
    if (selection.size === 0) return;
    event.preventDefault();
    requestMediaRemoval(orderedIds(selection));
  }
}

function orderedIds(selection: ReadonlySet<string>): string[] {
  return Object.keys(useGalleryStore.getState().photos).filter((id) =>
    selection.has(id)
  );
}

function SelectionActions() {
  const selection = useWorkspace((state) => state.mediaSelection);
  const aspectRatio = useGalleryStore((state) => state.settings.aspectRatio);
  const slides = useGalleryStore((state) => state.slides);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const [layoutId, setLayoutId] = useState("auto");

  const hasEmptySlots = slides.some(
    (slide) =>
      selectedSlideIds.has(slide.id) && slide.photoIds.some((id) => !id)
  );

  const orderedSelection = () => orderedIds(selection);

  const handleCreate = () => {
    const state = useGalleryStore.getState();
    const firstNewIndex = state.slides.length;
    withUndoToast(
      () => {
        if (layoutId === "auto") {
          state.createSlidesAutoLayout(orderedSelection());
        } else {
          state.createSlidesFromPhotos(orderedSelection(), layoutId);
        }
      },
      () => {
        const added = useGalleryStore.getState().slides.length - firstNewIndex;
        return added === 1 ? "Created 1 slide" : `Created ${added} slides`;
      }
    );
    setMediaSelection([]);
    setLayoutId("auto");
    focusFirstSlideFrom(firstNewIndex);
  };

  const handleFill = () => {
    useGalleryStore.getState().addPhotosToSelectedSlides(orderedSelection());
    setMediaSelection([]);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">{selection.size} selected</span>
        <div className="flex items-center gap-3">
          <button
            className="text-muted-foreground hover:text-destructive flex items-center gap-1"
            onClick={() => requestMediaRemoval(orderedSelection())}
            title="Remove from library (Delete)"
            type="button"
          >
            <Trash2 className="size-3.5" />
            Remove
          </button>
          <button
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setMediaSelection([])}
            type="button"
          >
            Clear
          </button>
        </div>
      </div>
      {selection.size > 1 && (
        <div className="space-y-1.5">
          <Select onValueChange={setLayoutId} value={layoutId}>
            <SelectTrigger aria-label="Layout" className="w-full" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto layout</SelectItem>
              {layoutsForAspect(aspectRatio).map((layout) => (
                <SelectItem key={layout.id} value={layout.id}>
                  {layout.name} ({layout.photoCount})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Hint>
            {layoutId === "auto"
              ? AUTO_LAYOUT_HINTS[aspectRatio]
              : "The media is divided across slides with this layout."}
          </Hint>
        </div>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={handleCreate} size="sm">
          <Plus />
          {selection.size === 1 ? "Create slide" : "Create slides"}
        </Button>
        {hasEmptySlots && (
          <Button
            onClick={handleFill}
            size="sm"
            title="Put the selected media into the empty slots of the selected slides"
            variant="secondary"
          >
            Fill empty slots
          </Button>
        )}
      </div>
    </div>
  );
}
