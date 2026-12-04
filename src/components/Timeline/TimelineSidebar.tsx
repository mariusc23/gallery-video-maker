import { GripVertical } from "lucide-react";
import { useEffect, useState } from "react";

import { isAudioFile } from "@/audio/audioFiles";
import { AddTitleSlideButton } from "@/components/Captions/AddTitleSlideButton";
import { type OpenedProjectFile } from "@/components/Project/LoadProjectDialog";
import { RecentProjectsList } from "@/components/Project/RecentProjectsList";
import { COLLAGE_LAYOUTS, isTitleSlide } from "@/data/layouts";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";
import { type Slide } from "@/types";
import { isMediaFile } from "@/utils/videoUtils";

interface TimelineSidebarProps {
  onOpenMediaLibraryWithPhotos?: (photoIds: string[]) => void;
  onOpenRecentProject: (project: OpenedProjectFile) => void;
}

export function TimelineSidebar({
  onOpenMediaLibraryWithPhotos,
  onOpenRecentProject,
}: TimelineSidebarProps) {
  const slides = useGalleryStore((state) => state.slides);
  const currentSlideId = useGalleryStore((state) => state.currentSlideId);
  const selectedSlideIds = useGalleryStore((state) => state.selectedSlideIds);
  const selectSlide = useGalleryStore((state) => state.selectSlide);
  const selectSlideRange = useGalleryStore((state) => state.selectSlideRange);
  const setPlayheadFrame = useGalleryStore((state) => state.setPlayheadFrame);
  const reorderSlides = useGalleryStore((state) => state.reorderSlides);
  const reorderSelectedSlides = useGalleryStore(
    (state) => state.reorderSelectedSlides
  );
  const selectAllSlides = useGalleryStore((state) => state.selectAllSlides);
  const clearSelection = useGalleryStore((state) => state.clearSelection);
  const addPhotos = useGalleryStore((state) => state.addPhotos);
  const addAudioTracks = useGalleryStore((state) => state.addAudioTracks);

  const [draggedIndex, setDraggedIndex] = useState<null | number>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<null | number>(null);
  const [isFileDragOver, setIsFileDragOver] = useState(false);

  // Keyboard shortcut for Cmd+A to select all slides
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "a") {
        // Only handle if slides exist and no input is focused
        const activeElement = document.activeElement;
        const isInputFocused =
          activeElement instanceof HTMLInputElement ||
          activeElement instanceof HTMLTextAreaElement ||
          (activeElement as HTMLElement)?.isContentEditable;

        if (slides.length > 0 && !isInputFocused) {
          e.preventDefault();
          selectAllSlides();
        }
      }

      if (e.key === "Escape") {
        // Don't clear selection if a dialog is open
        const isDialogOpen = document.querySelector('[role="dialog"]');
        if (!isDialogOpen) {
          // clearSelection();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [slides.length, selectAllSlides, clearSelection]);

  const handleSlideClick = (slideId: string, event: React.MouseEvent) => {
    const isMultiSelect = event.metaKey || event.ctrlKey;
    const isRangeSelect = event.shiftKey;

    // Prevent text selection when using modifier keys
    if (isMultiSelect || isRangeSelect) {
      event.preventDefault();
    }

    if (isRangeSelect) {
      selectSlideRange(slideId);
    } else {
      selectSlide(slideId, isMultiSelect);
    }

    // Calculate the start frame of the clicked slide and seek to it
    const slideIndex = slides.findIndex((s) => s.id === slideId);
    if (slideIndex !== -1) {
      let startFrame = 0;
      for (let i = 0; i < slideIndex; i++) {
        startFrame += slides[i].duration;
      }
      setPlayheadFrame(startFrame);
    }
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropTargetIndex(index);
  };

  const handleDragLeave = () => {
    setDropTargetIndex(null);
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    const sourceIndex = draggedIndex;

    if (sourceIndex !== null && sourceIndex !== targetIndex) {
      const draggedSlide = slides[sourceIndex];
      // If dragging a selected slide and multiple are selected, move all selected slides
      if (selectedSlideIds.has(draggedSlide.id) && selectedSlideIds.size > 1) {
        reorderSelectedSlides(targetIndex);
      } else {
        reorderSlides(sourceIndex, targetIndex);
      }
    }

    setDraggedIndex(null);
    setDropTargetIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDropTargetIndex(null);
  };

  // File drop handlers for the timeline area
  const handleFileDragOver = (e: React.DragEvent) => {
    // Only handle file drops, not slide reordering
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setIsFileDragOver(true);
    }
  };

  const handleFileDragLeave = (e: React.DragEvent) => {
    // Check if we're leaving the container entirely
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      setIsFileDragOver(false);
    }
  };

  const handleFileDrop = async (e: React.DragEvent) => {
    // Only handle file drops, not slide reordering
    if (!e.dataTransfer.types.includes("Files")) return;

    e.preventDefault();
    setIsFileDragOver(false);

    const dropped = Array.from(e.dataTransfer.files);
    const audioFiles = dropped.filter(isAudioFile);
    if (audioFiles.length > 0) void addAudioTracks(audioFiles);
    const files = dropped.filter(isMediaFile);

    if (files.length > 0) {
      const newPhotoIds = await addPhotos(files);
      onOpenMediaLibraryWithPhotos?.(newPhotoIds);
    }
  };

  return (
    <div
      className={cn(
        "flex h-full flex-col p-4 transition-colors",
        isFileDragOver && "bg-primary/10"
      )}
      onDragLeave={handleFileDragLeave}
      onDragOver={handleFileDragOver}
      onDrop={handleFileDrop}
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Timeline</h2>
          <p className="text-muted-foreground text-xs">
            {slides.length} {slides.length === 1 ? "slide" : "slides"}
          </p>
        </div>
        <AddTitleSlideButton />
      </div>

      <div className="flex-1 space-y-2">
        {slides.length === 0 ? (
          <div className="space-y-6">
            <div className="text-muted-foreground py-8 text-center text-sm">
              No slides yet.
              <br />
              Add photos or videos to get started.
            </div>
            <RecentProjectsList onOpen={onOpenRecentProject} />
          </div>
        ) : (
          <div className="space-y-2">
            {slides.map((slide, index) => {
              const isSelected = selectedSlideIds.has(slide.id);
              const isCurrent = currentSlideId === slide.id;
              // Show as dragging if this slide is dragged, or if it's selected and a selected slide is being dragged
              const draggedSlide =
                draggedIndex !== null ? slides[draggedIndex] : null;
              const isMultiDrag =
                draggedSlide &&
                selectedSlideIds.has(draggedSlide.id) &&
                selectedSlideIds.size > 1;
              const isDragging =
                draggedIndex === index || (isMultiDrag && isSelected);
              const isDropTarget = dropTargetIndex === index;

              return (
                <div
                  className={cn(
                    "bg-background flex cursor-pointer items-center gap-2 rounded border p-2 text-xs transition-colors select-none",
                    isCurrent &&
                      "border-primary ring-primary ring-2 ring-offset-1",
                    isSelected && !isCurrent && "border-primary",
                    !isSelected &&
                      !isCurrent &&
                      "hover:border-muted-foreground",
                    isDragging && "opacity-50",
                    isDropTarget &&
                      draggedIndex !== index &&
                      "border-primary border-2 border-dashed"
                  )}
                  draggable
                  key={slide.id}
                  onClick={(e) => handleSlideClick(slide.id, e)}
                  onDragEnd={handleDragEnd}
                  onDragLeave={handleDragLeave}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDrop={(e) => handleDrop(e, index)}
                >
                  <GripVertical className="text-muted-foreground h-4 w-4 flex-shrink-0 cursor-grab active:cursor-grabbing" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">Slide {index + 1}</div>
                    <div className="text-muted-foreground truncate">
                      {slideLabel(slide)}
                      {" · "}
                      {(slide.duration / 30).toFixed(1)}s
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function slideLabel(slide: Slide): string {
  if (isTitleSlide(slide)) return `Title: ${slide.caption?.text || "Untitled"}`;
  return (
    COLLAGE_LAYOUTS.find((l) => l.id === slide.layoutId)?.name || "Unknown"
  );
}
