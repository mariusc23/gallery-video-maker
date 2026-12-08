import { isAudioFile } from "@/audio/audioFiles";
import { useGalleryStore } from "@/store/useGalleryStore";
import { isMediaFile } from "@/utils/videoUtils";

import { openPanel, showNewMedia, useWorkspace } from "./workspace";

export const MEDIA_FILE_ACCEPT = "image/*,video/*,.heic,.heif,.mov,.m4v,.mkv";

export async function importFiles(files: File[]): Promise<void> {
  const media = files.filter(isMediaFile);
  const audio = files.filter((file) => !isMediaFile(file) && isAudioFile(file));
  const skipped = files
    .filter((file) => !isMediaFile(file) && !isAudioFile(file))
    .map((file) => file.name);
  useWorkspace.setState({ importFailures: skipped });
  if (media.length === 0 && audio.length > 0) openPanel("music");

  const { addAudioTracks, addPhotos } = useGalleryStore.getState();
  const [{ failed: failedMedia, photoIds }, failedAudio] = await Promise.all([
    media.length > 0 ? addPhotos(media) : { failed: [], photoIds: [] },
    audio.length > 0 ? addMusic(addAudioTracks, audio) : [],
  ]);
  showNewMedia(photoIds);
  const failed = [...failedMedia, ...failedAudio];
  if (failed.length > 0) {
    useWorkspace.setState((state) => ({
      importFailures: [...state.importFailures, ...failed],
    }));
  }
}

async function addMusic(
  addAudioTracks: (files: File[]) => Promise<{ failed: string[] }>,
  files: File[]
): Promise<string[]> {
  useWorkspace.setState({ isAddingMusic: true });
  try {
    return (await addAudioTracks(files)).failed;
  } finally {
    useWorkspace.setState({ isAddingMusic: false });
  }
}
