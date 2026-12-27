import { Button } from "@mariusc23/react/button";
import { IconButton } from "@mariusc23/react/icon-button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@mariusc23/react/item";
import { Kbd } from "@mariusc23/react/kbd";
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
import { DropButton } from "@/components/Layout/DropButton";
import { AspectRatioPicker } from "@/components/Project/AspectRatioPicker";
import { RecentProjectsList } from "@/components/Project/RecentProjectsList";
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
    <div className="bg-muted flex min-h-0 min-w-80 flex-1 flex-col [anchor-name:--stage]">
      <div className="flex h-11 shrink-0 items-center gap-2 px-3">
        <AspectRatioPicker />
        {slideCount > 0 && (
          <IconButton
            className="ml-auto"
            disabled={!isPlayerReady}
            label="Full screen"
            onClick={enterFullscreen}
            tooltip="Full screen (double-click the video)"
          >
            <Maximize />
          </IconButton>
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
    <Item
      className="bg-card items-start text-left"
      render={<button onClick={onClick} type="button" />}
      variant="outline"
    >
      <ItemMedia
        className={
          primary ? "bg-primary text-primary-foreground border-transparent" : ""
        }
        variant="icon"
      >
        <Icon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription className="line-clamp-none text-pretty">
          {description}
        </ItemDescription>
      </ItemContent>
    </Item>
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
      <div className="bg-primary text-primary-foreground mx-auto flex size-12 items-center justify-center rounded-xl">
        <GalleryHorizontalEnd className="size-6" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">
        Turn your photos into a video
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Add photos, videos and music. Let the app make a first draft, or build
        every slide yourself.
      </p>

      <DropButton
        className="mt-7 py-10"
        description="or click to choose files · music can go in too"
        icon={<Upload />}
        onClick={picker.open}
        title="Drop photos and videos here"
      />

      <div className="text-muted-foreground mt-5 flex items-center justify-center gap-2 text-sm">
        <Button onClick={onOpenProject} size="sm" variant="ghost">
          <FolderOpen />
          Open a project
          <Kbd>{MOD_KEY}O</Kbd>
        </Button>
      </div>

      {hasRecents && (
        <div className="bg-card mt-4 rounded-lg border p-2">
          <RecentProjectsList onOpen={onOpenRecent} />
        </div>
      )}
    </div>
  );
}
