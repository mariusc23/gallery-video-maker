import { create } from "zustand";

import type {
  AudioTrack,
  Photo,
  ProjectSettings,
  Slide,
  SlideCaption,
  SlotCropConfig,
} from "@/types";

import { createAudioTrack } from "@/audio/audioFiles";
import { fitSlidesToBeats, timelineBeats } from "@/audio/beats";
import { trackTimelineEnd } from "@/audio/musicEnvelope";
import { COLLAGE_LAYOUTS, isTitleSlide } from "@/data/layouts";
import { findTheme } from "@/data/themes";
import { DEFAULT_PROJECT_SETTINGS, DEFAULT_SLOT_CROP } from "@/types";
import { applyTheme } from "@/utils/applyTheme";
import { arrangeByDate, type ArrangeOptions } from "@/utils/arrangeByDate";
import { isVideo, normalizeSlides } from "@/utils/clipTiming";
import { getInitialSlotCrop } from "@/utils/cropUtils";
import { type PhotoMetadata } from "@/utils/photoMetadata";
import { createPhotoFromFile, generateId } from "@/utils/photoUtils";
import { makeTitleSlide } from "@/utils/titleSlides";

import { connectHistory, recordChange } from "./history";

export type AudioTrackUpdate = Partial<Omit<AudioTrack, "file" | "id" | "url">>;

export interface GalleryStore {
  addAudioTracks: (
    files: File[]
  ) => Promise<{ failed: string[]; tracks: AudioTrack[] }>;
  // Photo actions
  addPhotos: (files: File[]) => Promise<string[]>;
  addPhotosToSelectedSlides: (photoIds: string[]) => void;
  applyTheme: (themeId: string, slideIds?: string[]) => void;
  arrangePhotosByDate: (
    photoIds: string[],
    options: ArrangeOptions,
    mode: "append" | "replace"
  ) => void;
  audioTracks: AudioTrack[];
  batchChangeLayout: (slideIds: string[], newLayoutId: string) => void;
  // Batch actions
  batchUpdateSlides: (
    slideIds: string[],
    updates: Partial<Omit<Slide, "id" | "layoutId" | "photoIds">>
  ) => void;
  clearSelection: () => void;
  createSlidesAutoLayout: (photoIds: string[]) => void;
  // Slide actions
  createSlidesFromPhotos: (photoIds: string[], layoutId?: string) => void;

  currentSlideId: null | string;
  deleteSlides: (slideIds: string[]) => void;
  fitSlidesToBeats: (
    beatsPerSlide: number,
    slideIds?: ReadonlySet<string>
  ) => void;
  fps: number;

  getPhoto: (photoId: string) => Photo | undefined;
  getSlideAtFrame: (frame: number) => null | Slide;
  // Computed
  getTotalDuration: () => number;
  insertTitleSlide: (
    afterSlideId: null | string,
    caption?: Partial<SlideCaption>
  ) => string;
  isPlaying: boolean;
  // State
  photos: Record<string, Photo>;
  playheadFrame: number;
  removeAudioTrack: (trackId: string) => void;
  removePhotos: (photoIds: string[]) => void;
  reorderSelectedSlides: (targetIndex: number) => void;

  reorderSlides: (oldIndex: number, newIndex: number) => void;
  selectAllSlides: () => void;

  selectedSlideIds: Set<string>;
  // Selection actions
  selectSlide: (slideId: string, multi: boolean) => void;
  selectSlideRange: (slideId: string) => void;
  setCurrentSlide: (slideId: null | string) => void;
  // Playback actions
  setPlayheadFrame: (frame: number) => void;
  setPlaying: (playing: boolean) => void;

  settings: ProjectSettings;
  slides: Slide[];
  toggleSlideSelection: (slideId: string) => void;

  updateAudioTrack: (trackId: string, updates: AudioTrackUpdate) => void;
  updateCaptions: (slideIds: string[], updates: Partial<SlideCaption>) => void;
  updatePhotoMetadata: (updates: Record<string, PhotoMetadata>) => void;
  updateSettings: (updates: Partial<ProjectSettings>) => void;
  updateSlide: (slideId: string, updates: Partial<Slide>) => void;
  updateSlotCrop: (
    slideId: string,
    slotIndex: number,
    cropUpdates: Partial<SlotCropConfig>
  ) => void;
  // Upload progress
  uploadProgress: null | { completed: number; total: number };
}

export const useGalleryStore = create<GalleryStore>((setState, get) => {
  const set = (
    update:
      ((state: GalleryStore) => Partial<GalleryStore>) | Partial<GalleryStore>
  ) =>
    setState((state) => {
      const next = typeof update === "function" ? update(state) : update;
      if (next === state || (!next.slides && !next.photos)) return next;
      const slides = next.slides ?? state.slides;
      const normalized = normalizeSlides(slides, next.photos ?? state.photos);
      return normalized === slides ? next : { ...next, slides: normalized };
    });

  return {
    addAudioTracks: async (files: File[]) => {
      let startTime = Math.max(0, ...get().audioTracks.map(trackTimelineEnd));
      const tracks: AudioTrack[] = [];
      const failed: string[] = [];
      for (const file of files) {
        try {
          const track = await createAudioTrack(file, startTime);
          tracks.push(track);
          startTime = trackTimelineEnd(track);
        } catch (error) {
          console.warn(`Could not add ${file.name}`, error);
          failed.push(file.name);
        }
      }
      if (tracks.length > 0) {
        recordChange(
          tracks.length === 1 ? "Add music" : "Add music tracks",
          () =>
            set((state) => ({ audioTracks: [...state.audioTracks, ...tracks] }))
        );
      }
      return { failed, tracks };
    },
    // Photo actions
    addPhotos: async (files: File[]) => {
      const { photos: existingPhotos } = get();
      const newPhotos: Photo[] = [];

      // Create a set of existing file signatures (name + size) for deduplication
      const existingSignatures = new Set(
        Object.values(existingPhotos).map(
          (p) => `${p.file.name}:${p.file.size}`
        )
      );

      // Filter out duplicate files
      const uniqueFiles = files.filter((file) => {
        const signature = `${file.name}:${file.size}`;
        return !existingSignatures.has(signature);
      });

      if (uniqueFiles.length === 0) {
        return [];
      }

      // Set initial progress
      set({ uploadProgress: { completed: 0, total: uniqueFiles.length } });

      for (let i = 0; i < uniqueFiles.length; i++) {
        try {
          const photo = await createPhotoFromFile(uniqueFiles[i]);
          newPhotos.push(photo);
        } catch (error) {
          console.error("Failed to process photo:", error);
        }
        // Update progress after each photo
        set({
          uploadProgress: { completed: i + 1, total: uniqueFiles.length },
        });
      }

      if (newPhotos.length === 0) {
        set({ uploadProgress: null });
        return [];
      }

      recordChange(newPhotos.length === 1 ? "Add photo" : "Add photos", () =>
        set((state) => {
          const photos = { ...state.photos };
          newPhotos.forEach((photo) => {
            photos[photo.id] = photo;
          });
          return { photos, uploadProgress: null };
        })
      );

      // Return the IDs of newly added photos
      return newPhotos.map((photo) => photo.id);
    },
    addPhotosToSelectedSlides: (photoIds: string[]) => {
      recordChange("Add photos to slides", () =>
        set((state) => {
          const { selectedSlideIds, slides } = state;
          if (selectedSlideIds.size === 0 || photoIds.length === 0) {
            return state;
          }

          const selectedSlides = slides.filter((s) =>
            selectedSlideIds.has(s.id)
          );
          const updatedSlides = [...slides];

          selectedSlides.forEach((slide) => {
            const slideIndex = updatedSlides.findIndex(
              (s) => s.id === slide.id
            );
            if (slideIndex === -1) return;

            // Add photos to slide, replacing empty slots first
            const currentPhotoIds = [...slide.photoIds];
            let photoIndex = 0;

            // Fill empty slots first
            for (
              let i = 0;
              i < currentPhotoIds.length && photoIndex < photoIds.length;
              i++
            ) {
              if (!currentPhotoIds[i] || currentPhotoIds[i] === "") {
                currentPhotoIds[i] = photoIds[photoIndex];
                photoIndex++;
              }
            }

            updatedSlides[slideIndex] = {
              ...slide,
              photoIds: currentPhotoIds,
            };
          });

          return { slides: updatedSlides };
        })
      );
    },
    applyTheme: (themeId: string, slideIds?: string[]) => {
      const theme = findTheme(themeId);
      if (!theme) return;
      recordChange(`Apply ${theme.name} theme`, () =>
        set((state) => applyTheme(state, theme, slideIds))
      );
    },

    arrangePhotosByDate: (photoIds, options, mode) => {
      const { photos, settings } = get();
      const newSlides = arrangeByDate(
        photoIds.map((id) => photos[id]).filter((photo) => photo !== undefined),
        options,
        { aspectRatio: settings.aspectRatio, createId: generateId }
      );
      if (newSlides.length === 0) return;
      recordChange("Arrange by date", () =>
        set((state) => ({
          currentSlideId: newSlides[0].id,
          selectedSlideIds: new Set([newSlides[0].id]),
          slides:
            mode === "replace" ? newSlides : [...state.slides, ...newSlides],
        }))
      );
    },
    audioTracks: [],
    batchChangeLayout: (slideIds: string[], newLayoutId: string) => {
      recordChange("Change layout", () =>
        set((state) => {
          const { slides } = state;
          const newLayout = COLLAGE_LAYOUTS.find((l) => l.id === newLayoutId);
          if (!newLayout) {
            console.error("Layout not found:", newLayoutId);
            return state;
          }
          if (newLayout.photoCount === 0) return state;

          const titleSlideIds = slides
            .filter((s) => slideIds.includes(s.id) && isTitleSlide(s))
            .map((s) => s.id);
          const photoSlideIds = slideIds.filter(
            (id) => !titleSlideIds.includes(id)
          );

          // Get selected slides
          const selectedSlides = slides.filter((s) =>
            photoSlideIds.includes(s.id)
          );

          if (selectedSlides.length === 0) {
            return state;
          }

          // Collect all photos from selected slides (excluding empty slots)
          const allPhotos: string[] = [];
          const captionAtPhoto = new Map<number, SlideCaption>();
          selectedSlides.forEach((slide) => {
            const firstPhotoIndex = allPhotos.length;
            slide.photoIds.forEach((photoId) => {
              if (photoId && photoId !== "") {
                allPhotos.push(photoId);
              }
            });
            if (slide.caption && allPhotos.length > firstPhotoIndex) {
              captionAtPhoto.set(firstPhotoIndex, slide.caption);
            }
          });

          // Create new slides with redistributed photos
          const newSlides: Slide[] = [];
          let photoIndex = 0;

          // Keep creating slides until we run out of photos
          while (photoIndex < allPhotos.length) {
            const photoIds: string[] = [];
            let caption: SlideCaption | undefined;

            // Fill this slide with photos
            for (let i = 0; i < newLayout.photoCount; i++) {
              if (photoIndex < allPhotos.length) {
                caption ??= captionAtPhoto.get(photoIndex);
                photoIds.push(allPhotos[photoIndex]);
                photoIndex++;
              } else {
                // Fill remaining slots with empty strings
                photoIds.push("");
              }
            }

            // Use properties from the first selected slide as template
            const templateSlide = selectedSlides[0];
            newSlides.push({
              ...(caption ? { caption } : {}),
              duration: templateSlide.duration,
              id: generateId(),
              layoutId: newLayoutId,
              photoIds,
              transition: templateSlide.transition,
            });
          }

          // Replace selected slides with new slides in the timeline
          // Find the index of the first selected slide
          const firstSelectedIndex = slides.findIndex((s) =>
            photoSlideIds.includes(s.id)
          );

          // Remove all selected slides and insert new ones at the first position
          const updatedSlides = slides.filter(
            (s) => !photoSlideIds.includes(s.id)
          );
          updatedSlides.splice(firstSelectedIndex, 0, ...newSlides);

          return {
            currentSlideId: newSlides[0]?.id ?? null,
            selectedSlideIds: new Set([
              ...newSlides.map((slide) => slide.id),
              ...titleSlideIds,
            ]),
            slides: updatedSlides,
          };
        })
      );
    },
    // Batch actions
    batchUpdateSlides: (slideIds: string[], updates) => {
      recordChange("Edit slides", () =>
        set((state) => ({
          slides: state.slides.map((slide) =>
            slideIds.includes(slide.id)
              ? ({ ...slide, ...updates } as Slide)
              : slide
          ),
        }))
      );
    },
    clearSelection: () => {
      set({ currentSlideId: null, selectedSlideIds: new Set() });
    },
    createSlidesAutoLayout: (photoIds: string[]) => {
      const { photos } = get();
      const newSlides: Slide[] = [];

      if (photoIds.length === 0) return;

      // Helper to check if photo is landscape (aspectRatio >= 1)
      const isLandscape = (photoId: string): boolean => {
        const photo = photos[photoId];
        return photo ? photo.aspectRatio >= 1 : true; // Default to landscape if photo not found
      };

      // Helper to create slide with face-based crop
      const createSlide = (
        layoutId: string,
        slidePhotoIds: string[]
      ): Slide => {
        const layout = COLLAGE_LAYOUTS.find((l) => l.id === layoutId);
        const slotCrops = slidePhotoIds.map((photoId, idx) => {
          const photo = photos[photoId];
          const slot = layout?.slots[idx];
          return slot
            ? getInitialSlotCrop(photo, slot)
            : { ...DEFAULT_SLOT_CROP };
        });

        return {
          duration: 90,
          id: generateId(),
          layoutId,
          photoIds: slidePhotoIds,
          slotCrops,
          transition: { duration: 15, type: "fade" },
        };
      };

      let i = 0;
      while (i < photoIds.length) {
        const currentPhotoId = photoIds[i];
        const nextPhotoId = photoIds[i + 1];

        if (isVideo(photos[currentPhotoId]) || isLandscape(currentPhotoId)) {
          // Landscape photo → single slide
          newSlides.push(createSlide("single", [currentPhotoId]));
          i++;
        } else {
          // Current photo is portrait
          if (!nextPhotoId || isVideo(photos[nextPhotoId])) {
            newSlides.push(createSlide("single", [currentPhotoId]));
            i++;
          } else if (!isLandscape(nextPhotoId)) {
            // Next photo is also portrait → split-horizontal (50/50)
            newSlides.push(
              createSlide("split-horizontal", [currentPhotoId, nextPhotoId])
            );
            i += 2;
          } else {
            // Next photo is landscape → side-by-side with landscape in large slot
            // Always use large-right to preserve photo order (current photo first, then next)
            newSlides.push(
              createSlide("side-by-side-large-right", [
                currentPhotoId,
                nextPhotoId,
              ])
            );
            i += 2;
          }
        }
      }

      recordChange(
        newSlides.length === 1 ? "Create slide" : "Create slides",
        () =>
          set((state) => ({
            slides: [...state.slides, ...newSlides],
          }))
      );
    },

    // Slide actions
    createSlidesFromPhotos: (photoIds: string[], layoutId?: string) => {
      const { photos } = get();
      const newSlides: Slide[] = [];

      if (photoIds.length === 0) return;

      // Default to single photo layout if no layout specified or only 1 photo
      const selectedLayoutId = layoutId || "single";
      const layout = COLLAGE_LAYOUTS.find((l) => l.id === selectedLayoutId);
      if (!layout) {
        console.error("Layout not found:", selectedLayoutId);
        return;
      }
      if (layout.photoCount === 0) return;

      // Chunk photos into groups matching layout photo count
      const chunks: string[][] = [];
      for (let i = 0; i < photoIds.length; i += layout.photoCount) {
        chunks.push(photoIds.slice(i, i + layout.photoCount));
      }

      chunks.forEach((chunk) => {
        // Fill with photos or empty strings if not enough
        const photoIdsForSlide = [...chunk];
        while (photoIdsForSlide.length < layout.photoCount) {
          photoIdsForSlide.push("");
        }

        // Calculate initial crop configs based on face detection
        const slotCrops = photoIdsForSlide.map((photoId, idx) => {
          const photo = photos[photoId];
          const slot = layout.slots[idx];
          return getInitialSlotCrop(photo, slot);
        });

        const slide: Slide = {
          duration: 90, // 3 seconds at 30fps
          id: generateId(),
          layoutId: selectedLayoutId,
          photoIds: photoIdsForSlide,
          slotCrops,
          transition: { duration: 15, type: "fade" }, // 0.5s fade
        };
        newSlides.push(slide);
      });

      recordChange(
        newSlides.length === 1 ? "Create slide" : "Create slides",
        () =>
          set((state) => ({
            slides: [...state.slides, ...newSlides],
          }))
      );
    },

    currentSlideId: null,

    deleteSlides: (slideIds: string[]) => {
      recordChange(
        slideIds.length === 1 ? "Delete slide" : "Delete slides",
        () =>
          set((state) => {
            const slides = state.slides.filter(
              (slide) => !slideIds.includes(slide.id)
            );
            const selectedSlideIds = new Set(
              Array.from(state.selectedSlideIds).filter(
                (id) => !slideIds.includes(id)
              )
            );
            const currentSlideId = slideIds.includes(state.currentSlideId ?? "")
              ? null
              : state.currentSlideId;

            return { currentSlideId, selectedSlideIds, slides };
          })
      );
    },

    fitSlidesToBeats: (beatsPerSlide, slideIds) => {
      const track = get().audioTracks.find((t) => (t.beats?.length ?? 0) > 0);
      if (!track) return;
      const beats = timelineBeats(track);
      recordChange("Fit slides to beats", () =>
        set((state) => ({
          slides: fitSlidesToBeats(
            state.slides,
            state.photos,
            beats,
            beatsPerSlide,
            slideIds
          ),
        }))
      );
    },

    fps: 30,

    getPhoto: (photoId: string) => {
      return get().photos[photoId];
    },

    getSlideAtFrame: (frame: number) => {
      const { slides } = get();
      let currentFrame = 0;

      for (const slide of slides) {
        if (frame >= currentFrame && frame < currentFrame + slide.duration) {
          return slide;
        }
        currentFrame += slide.duration;
      }

      return null;
    },

    // Computed
    getTotalDuration: () => {
      const { slides } = get();
      return slides.reduce((total, slide) => total + slide.duration, 0);
    },

    insertTitleSlide: (afterSlideId, caption) => {
      const slide = makeTitleSlide(caption);
      recordChange("Add title slide", () =>
        set((state) => {
          const index = state.slides.findIndex((s) => s.id === afterSlideId);
          const slides = [...state.slides];
          slides.splice(index === -1 ? slides.length : index + 1, 0, slide);
          return {
            currentSlideId: slide.id,
            selectedSlideIds: new Set([slide.id]),
            slides,
          };
        })
      );
      return slide.id;
    },

    isPlaying: false,

    // Initial state
    photos: {},

    playheadFrame: 0,

    removeAudioTrack: (trackId: string) => {
      recordChange("Remove music", () =>
        set((state) => ({
          audioTracks: state.audioTracks.filter(
            (track) => track.id !== trackId
          ),
        }))
      );
    },

    removePhotos: (photoIds: string[]) => {
      recordChange(
        photoIds.length === 1 ? "Remove photo" : "Remove photos",
        () =>
          set((state) => {
            const photos = { ...state.photos };
            photoIds.forEach((id) => {
              delete photos[id];
            });

            const slides = state.slides.filter(
              (slide) =>
                !slide.photoIds.some((id) => photoIds.includes(id)) ||
                slide.photoIds.some((id) => id && !photoIds.includes(id))
            );

            return { photos, slides };
          })
      );
    },

    reorderSelectedSlides: (targetIndex: number) => {
      recordChange("Move slides", () =>
        set((state) => {
          const { selectedSlideIds, slides } = state;
          if (selectedSlideIds.size === 0) return state;

          // Separate selected and non-selected slides, preserving their relative order
          const selectedSlides: typeof slides = [];
          const nonSelectedSlides: typeof slides = [];

          slides.forEach((slide) => {
            if (selectedSlideIds.has(slide.id)) {
              selectedSlides.push(slide);
            } else {
              nonSelectedSlides.push(slide);
            }
          });

          // Find how many non-selected slides come before the target
          let insertPosition = 0;
          let slidesBeforeTarget = 0;
          for (
            let i = 0;
            i < slides.length && slidesBeforeTarget < targetIndex;
            i++
          ) {
            if (!selectedSlideIds.has(slides[i].id)) {
              insertPosition++;
            }
            slidesBeforeTarget++;
          }

          // Clamp insert position
          insertPosition = Math.min(insertPosition, nonSelectedSlides.length);

          // Insert selected slides at the target position
          const newSlides = [...nonSelectedSlides];
          newSlides.splice(insertPosition, 0, ...selectedSlides);

          return { slides: newSlides };
        })
      );
    },

    reorderSlides: (oldIndex: number, newIndex: number) => {
      if (oldIndex === newIndex) return;
      recordChange("Move slide", () =>
        set((state) => {
          const slides = [...state.slides];
          const [movedSlide] = slides.splice(oldIndex, 1);
          slides.splice(newIndex, 0, movedSlide);
          return { slides };
        })
      );
    },

    selectAllSlides: () => {
      set((state) => {
        const { slides } = state;
        if (slides.length === 0) return state;

        const selectedSlideIds = new Set(slides.map((s) => s.id));
        return {
          currentSlideId: state.currentSlideId || slides[0].id,
          selectedSlideIds,
        };
      });
    },

    selectedSlideIds: new Set(),

    // Selection actions
    selectSlide: (slideId: string, multi: boolean) => {
      set((state) => {
        if (multi) {
          const selectedSlideIds = new Set(state.selectedSlideIds);
          if (selectedSlideIds.has(slideId)) {
            selectedSlideIds.delete(slideId);
          } else {
            selectedSlideIds.add(slideId);
          }
          return {
            currentSlideId: slideId,
            selectedSlideIds,
          };
        } else {
          return {
            currentSlideId: slideId,
            selectedSlideIds: new Set([slideId]),
          };
        }
      });
    },

    selectSlideRange: (slideId: string) => {
      set((state) => {
        const { currentSlideId, slides } = state;

        // If no current slide, just select the clicked one
        if (!currentSlideId) {
          return {
            currentSlideId: slideId,
            selectedSlideIds: new Set([slideId]),
          };
        }

        // Find indices of current and clicked slides
        const currentIndex = slides.findIndex((s) => s.id === currentSlideId);
        const clickedIndex = slides.findIndex((s) => s.id === slideId);

        if (currentIndex === -1 || clickedIndex === -1) {
          return state;
        }

        // Select all slides between current and clicked (inclusive)
        const startIndex = Math.min(currentIndex, clickedIndex);
        const endIndex = Math.max(currentIndex, clickedIndex);
        const selectedSlideIds = new Set<string>();

        for (let i = startIndex; i <= endIndex; i++) {
          selectedSlideIds.add(slides[i].id);
        }

        return {
          currentSlideId: slideId,
          selectedSlideIds,
        };
      });
    },

    setCurrentSlide: (slideId: null | string) => {
      set({ currentSlideId: slideId });
    },

    // Playback actions
    setPlayheadFrame: (frame: number) => {
      set({ playheadFrame: frame });
    },

    setPlaying: (playing: boolean) => {
      set({ isPlaying: playing });
    },

    settings: DEFAULT_PROJECT_SETTINGS,

    slides: [],

    toggleSlideSelection: (slideId: string) => {
      set((state) => {
        const selectedSlideIds = new Set(state.selectedSlideIds);
        if (selectedSlideIds.has(slideId)) {
          selectedSlideIds.delete(slideId);
        } else {
          selectedSlideIds.add(slideId);
        }
        return { selectedSlideIds };
      });
    },

    updateAudioTrack: (trackId: string, updates: AudioTrackUpdate) => {
      recordChange("Edit music", () =>
        set((state) => ({
          audioTracks: state.audioTracks.map((track) =>
            track.id === trackId ? { ...track, ...updates } : track
          ),
        }))
      );
    },

    updateCaptions: (slideIds: string[], updates: Partial<SlideCaption>) => {
      recordChange("Edit captions", () =>
        set((state) => ({
          slides: state.slides.map((slide) =>
            slide.caption && slideIds.includes(slide.id)
              ? { ...slide, caption: { ...slide.caption, ...updates } }
              : slide
          ),
        }))
      );
    },

    updatePhotoMetadata: (updates) => {
      recordChange("Analyze photos", () =>
        set((state) => {
          const photos = { ...state.photos };
          let changed = false;
          for (const [id, metadata] of Object.entries(updates)) {
            if (!photos[id] || Object.keys(metadata).length === 0) continue;
            photos[id] = { ...photos[id], ...metadata };
            changed = true;
          }
          return changed ? { photos } : state;
        })
      );
    },

    updateSettings: (updates: Partial<ProjectSettings>) => {
      recordChange(
        "Change project settings",
        () => set((state) => ({ settings: { ...state.settings, ...updates } })),
        { mergeKey: `settings:${Object.keys(updates).sort().join(",")}` }
      );
    },

    updateSlide: (slideId: string, updates: Partial<Slide>) => {
      recordChange("Edit slide", () =>
        set((state) => ({
          slides: state.slides.map((slide) =>
            slide.id === slideId ? ({ ...slide, ...updates } as Slide) : slide
          ),
        }))
      );
    },

    updateSlotCrop: (
      slideId: string,
      slotIndex: number,
      cropUpdates: Partial<SlotCropConfig>
    ) => {
      recordChange("Adjust crop", () =>
        set((state) => ({
          slides: state.slides.map((slide) => {
            if (slide.id !== slideId) return slide;

            // Initialize slotCrops array if needed
            const slotCrops = slide.slotCrops
              ? [...slide.slotCrops]
              : Array(slide.photoIds.length)
                  .fill(null)
                  .map(() => ({ ...DEFAULT_SLOT_CROP }));

            // Extend array if needed
            while (slotCrops.length <= slotIndex) {
              slotCrops.push({ ...DEFAULT_SLOT_CROP });
            }

            // Update the specific slot
            slotCrops[slotIndex] = { ...slotCrops[slotIndex], ...cropUpdates };

            return { ...slide, slotCrops };
          }),
        }))
      );
    },

    uploadProgress: null,
  };
});

connectHistory(useGalleryStore);
