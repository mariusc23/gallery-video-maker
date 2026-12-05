import type { GalleryStore } from "../useGalleryStore";

export type GetGallery = () => GalleryStore;

export type SetGallery = (
  update:
    ((state: GalleryStore) => Partial<GalleryStore>) | Partial<GalleryStore>
) => void;

export type SliceCreator<Slice> = (set: SetGallery, get: GetGallery) => Slice;
