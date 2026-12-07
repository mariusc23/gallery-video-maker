import {
  FolderOpen,
  GalleryHorizontalEnd,
  Maximize,
  MousePointerClick,
  Upload,
  WandSparkles,
} from "lucide-react";
import { lazy, Suspense } from "react";

import type { OpenedProjectFile } from "@/components/Project/LoadProjectDialog";

import { importFiles, MEDIA_FILE_ACCEPT } from "@/app/importFiles";
import { MOD_KEY } from "@/app/keys";
import { useFilePicker } from "@/app/useFilePicker";
import { openPanel, setMediaSelection } from "@/app/workspace";
import { AspectRatioPicker } from "@/components/Project/AspectRatioPicker";
import { RecentProjectsList } from "@/components/Project/RecentProjectsList";
import { Button } from "@/components/ui/button";
import { supportsFilePickers } from "@/project/fileAccess";
import { useRecentProjects } from "@/project/recentProjects";
import { useGalleryStore } from "@/store/useGalleryStore";

import { enterFullscreen, usePlayerStatus } from "./playerBridge";

const PreviewPlayer = lazy(() =>
  import("./PreviewPlayer").then((module) => ({
    default: module.PreviewPlayer,
  }))
);

interface StageProps {
  onMakeVideo: () => void;
  onOpenProject: () => void;
  onOpenRecent: (project: OpenedProjectFile) => void;
}

export function Stage({
  onMakeVideo,
  onOpenProject,
  onOpenRecent,
}: StageProps) {
  const slideCount = useGalleryStore((state) => state.slides.length);
  const totalDuration = useGalleryStore((state) => state.getTotalDuration());
  const mediaCount = useGalleryStore(
    (state) => Object.keys(state.photos).length
  );
  const isPlayerReady = usePlayerStatus((state) => state.isReady);

  return (
    <div className="bg-stage flex min-h-0 min-w-80 flex-1 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 px-3">
        <AspectRatioPicker className="hover:bg-accent h-7 border-transparent bg-transparent text-xs shadow-none dark:bg-transparent" />
        {slideCount > 0 && (
          <Button
            aria-label="Full screen"
            className="ml-auto"
            disabled={!isPlayerReady}
            onClick={enterFullscreen}
            size="icon-sm"
            title="Full screen (double-click the video)"
            variant="ghost"
          >
            <Maximize />
          </Button>
        )}
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-6 pb-6">
        {slideCount > 0 ? (
          <div className="[container-type:size] flex h-full w-full items-center justify-center">
            <Suspense>
              <PreviewPlayer durationInFrames={totalDuration || 90} />
            </Suspense>
          </div>
        ) : mediaCount > 0 ? (
          <ChooseStart mediaCount={mediaCount} onMakeVideo={onMakeVideo} />
        ) : (
          <Welcome onOpenProject={onOpenProject} onOpenRecent={onOpenRecent} />
        )}
      </div>
    </div>
  );
}

function ChooseStart({
  mediaCount,
  onMakeVideo,
}: {
  mediaCount: number;
  onMakeVideo: () => void;
}) {
  const startManually = () => {
    setMediaSelection(Object.keys(useGalleryStore.getState().photos));
    openPanel("media");
  };

  return (
    <div className="w-full max-w-xl text-center">
      <h2 className="text-xl font-semibold tracking-tight">
        {mediaCount === 1 ? "1 item" : `${mediaCount} items`} in your library
      </h2>
      <p className="text-muted-foreground mt-1.5 text-sm">
        How do you want to start?
      </p>
      <div className="mt-6 grid gap-3 text-left sm:grid-cols-2">
        <StartCard
          description="A first draft in the order the photos were taken, with collages, day titles and a theme."
          icon={WandSparkles}
          onClick={onMakeVideo}
          primary
          title="Make a video for me"
        />
        <StartCard
          description="Select media in the library, then create slides. Drag media onto any slide to swap it."
          icon={MousePointerClick}
          onClick={startManually}
          title="Build it slide by slide"
        />
      </div>
    </div>
  );
}

function StartCard({
  description,
  icon: Icon,
  onClick,
  primary,
  title,
}: {
  description: string;
  icon: typeof Upload;
  onClick: () => void;
  primary?: boolean;
  title: string;
}) {
  return (
    <button
      className="group bg-panel hover:border-primary/60 focus-visible:ring-ring/50 flex flex-col items-start gap-3 rounded-xl border p-4 text-left shadow-sm transition-all outline-none hover:shadow-md focus-visible:ring-2"
      onClick={onClick}
      type="button"
    >
      <span
        className={
          primary
            ? "from-primary flex size-9 items-center justify-center rounded-lg bg-linear-to-br to-fuchsia-500 text-white"
            : "bg-muted text-foreground flex size-9 items-center justify-center rounded-lg"
        }
      >
        <Icon className="size-4.5" />
      </span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
          {description}
        </span>
      </span>
    </button>
  );
}

function Welcome({
  onOpenProject,
  onOpenRecent,
}: {
  onOpenProject: () => void;
  onOpenRecent: (project: OpenedProjectFile) => void;
}) {
  const hasRecents = useRecentProjects(
    (state) => supportsFilePickers() && state.entries.length > 0
  );
  const picker = useFilePicker(MEDIA_FILE_ACCEPT, (files) => {
    void importFiles(files);
  });

  return (
    <div className="w-full max-w-lg py-6 text-center">
      {picker.input}
      <div className="from-primary mx-auto flex size-12 items-center justify-center rounded-2xl bg-linear-to-br to-fuchsia-500 text-white shadow-lg">
        <GalleryHorizontalEnd className="size-6" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">
        Turn your photos into a video
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Add photos, videos and music. Let the app make a first draft, or build
        every slide yourself.
      </p>

      <button
        className="bg-panel/60 border-muted-foreground/25 hover:border-primary/60 hover:bg-primary/5 focus-visible:ring-ring/50 mt-7 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 transition-colors outline-none focus-visible:ring-2"
        onClick={picker.open}
        type="button"
      >
        <Upload className="text-muted-foreground size-7" strokeWidth={1.5} />
        <span className="text-sm font-medium">Drop photos and videos here</span>
        <span className="text-muted-foreground text-xs">
          or click to choose files · music can go in too
        </span>
      </button>

      <div className="text-muted-foreground mt-5 flex items-center justify-center gap-2 text-sm">
        <Button onClick={onOpenProject} size="sm" variant="ghost">
          <FolderOpen />
          Open a project
          <span className="text-muted-foreground text-xs">{MOD_KEY}O</span>
        </Button>
      </div>

      {hasRecents && (
        <div className="bg-panel mt-4 rounded-xl border p-2 shadow-sm">
          <RecentProjectsList onOpen={onOpenRecent} />
        </div>
      )}
    </div>
  );
}
