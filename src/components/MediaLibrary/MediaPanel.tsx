import { Button } from "@mariusc23/react/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@mariusc23/react/empty";
import { Progress, ProgressLabel } from "@mariusc23/react/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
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
import { layoutsForAspect } from "@/data/layouts";
import { useGalleryStore } from "@/store/useGalleryStore";
import { ALL_MEDIA, filterMedia, type MediaQuery } from "@/utils/mediaFilter";

import { MediaFilterBar } from "./MediaFilterBar";
import { MediaGrid } from "./MediaGrid";
import { MediaItem } from "./MediaItem";
import { MediaLibraryTools } from "./MediaLibraryTools";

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
          <Progress className="px-4 pt-3" value={progressPercent}>
            <ProgressLabel className="text-xs">
              Importing {uploadProgress.completed} of {uploadProgress.total}
            </ProgressLabel>
          </Progress>
        )}

        {photoList.length === 0 ? (
          !uploadProgress && (
            <Empty className="md:p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ImagePlus />
                </EmptyMedia>
                <EmptyTitle>No media yet</EmptyTitle>
                <EmptyDescription>
                  Click Add, or drop photos and videos anywhere in the window.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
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
    void requestMediaRemoval(orderedIds(selection));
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

  const layoutOptions = [
    { label: "Auto layout", value: "auto" },
    ...layoutsForAspect(aspectRatio).map((layout) => ({
      label: `${layout.name} (${layout.photoCount})`,
      value: layout.id,
    })),
  ];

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
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{selection.size} selected</span>
        <div className="flex items-center gap-1">
          <Button
            onClick={() => void requestMediaRemoval(orderedSelection())}
            size="xs"
            title="Remove from library (Delete)"
            variant="ghost"
          >
            <Trash2 />
            Remove
          </Button>
          <Button
            onClick={() => setMediaSelection([])}
            size="xs"
            variant="ghost"
          >
            Clear
          </Button>
        </div>
      </div>
      {selection.size > 1 && (
        <div className="space-y-1.5">
          <Select
            items={layoutOptions}
            onValueChange={(value) => value && setLayoutId(value)}
            value={layoutId}
          >
            <SelectTrigger aria-label="Layout" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {layoutOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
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
