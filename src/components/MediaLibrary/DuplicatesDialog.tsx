import { Badge } from "@mariusc23/react/badge";
import { Button } from "@mariusc23/react/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@mariusc23/react/dialog";
import { Empty, EmptyTitle } from "@mariusc23/react/empty";
import {
  Panel,
  PanelContent,
  PanelHeader,
  PanelTitle,
} from "@mariusc23/react/panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mariusc23/react/select";
import { cn } from "@mariusc23/recipes/utils";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import type { Photo } from "@/types";

import { Field } from "@/components/Layout/Panel";
import { useGalleryStore } from "@/store/useGalleryStore";
import {
  DEFAULT_DUPLICATE_OPTIONS,
  type DuplicateOptions,
  findDuplicateGroups,
} from "@/utils/duplicates";

import { AnalyzePhotosNotice } from "./AnalyzePhotosNotice";
import { VideoBadge } from "./VideoBadge";

const MATCHES: { label: string; value: Strictness }[] = [
  { label: "Exact copies", value: "exact" },
  { label: "Near duplicates", value: "similar" },
  { label: "Similar shots", value: "loose" },
];

interface DuplicatesDialogProps {
  onOpenChange: (open: boolean) => void;
  onRemoved: (photoIds: string[]) => void;
  open: boolean;
}

type Strictness = "exact" | "loose" | "similar";

const STRICTNESS: Record<Strictness, DuplicateOptions> = {
  exact: { ...DEFAULT_DUPLICATE_OPTIONS, burstThreshold: 4, threshold: 2 },
  loose: { ...DEFAULT_DUPLICATE_OPTIONS, burstThreshold: 20, threshold: 12 },
  similar: DEFAULT_DUPLICATE_OPTIONS,
};

export function DuplicatesDialog({
  onOpenChange,
  onRemoved,
  open,
}: DuplicatesDialogProps) {
  const photos = useGalleryStore((state) => state.photos);
  const removePhotos = useGalleryStore((state) => state.removePhotos);
  const [strictness, setStrictness] = useState<Strictness>("similar");
  const [keepOverrides, setKeepOverrides] = useState<Record<string, boolean>>(
    {}
  );

  const groups = useMemo(
    () => findDuplicateGroups(Object.values(photos), STRICTNESS[strictness]),
    [photos, strictness]
  );

  const isKept = (photoId: string, keepId: string) =>
    keepOverrides[photoId] ?? photoId === keepId;

  const removeIds = groups.flatMap((group) =>
    group.photoIds.filter((id) => !isKept(id, group.keepId))
  );

  const toggle = (photoId: string, keepId: string) =>
    setKeepOverrides((current) => ({
      ...current,
      [photoId]: !isKept(photoId, keepId),
    }));

  const handleRemove = () => {
    if (removeIds.length === 0) return;
    removePhotos(removeIds);
    setKeepOverrides({});
    onRemoved(removeIds);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Find duplicates</DialogTitle>
          <DialogDescription>
            Similar photos are grouped. The sharpest one is kept; click a photo
            to keep or remove it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <AnalyzePhotosNotice />

          <Field label="Match">
            <Select
              items={MATCHES}
              onValueChange={(value) => value && setStrictness(value)}
              value={strictness}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MATCHES.map((match) => (
                  <SelectItem key={match.value} value={match.value}>
                    {match.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {groups.length === 0 ? (
            <Empty>
              <EmptyTitle>No duplicates found</EmptyTitle>
            </Empty>
          ) : (
            groups.map((group) => (
              <Panel key={group.keepId}>
                <PanelHeader>
                  <PanelTitle>{group.photoIds.length} similar</PanelTitle>
                </PanelHeader>
                <PanelContent className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                  {group.photoIds.map((photoId) => (
                    <DuplicateItem
                      isKept={isKept(photoId, group.keepId)}
                      isSuggested={photoId === group.keepId}
                      key={photoId}
                      onToggle={() => toggle(photoId, group.keepId)}
                      photo={photos[photoId]}
                    />
                  ))}
                </PanelContent>
              </Panel>
            ))
          )}
        </div>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            Close
          </Button>
          <Button
            disabled={removeIds.length === 0}
            onClick={handleRemove}
            variant="destructive"
          >
            Remove{" "}
            {removeIds.length === 1 ? "1 photo" : `${removeIds.length} photos`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DuplicateItem({
  isKept,
  isSuggested,
  onToggle,
  photo,
}: {
  isKept: boolean;
  isSuggested: boolean;
  onToggle: () => void;
  photo: Photo;
}) {
  return (
    <button
      aria-pressed={isKept}
      className={cn(
        "focus-visible:ring-ring/40 relative aspect-square cursor-pointer overflow-hidden rounded-md border-2 transition-all outline-none focus-visible:ring-3",
        isKept ? "border-primary" : "border-transparent opacity-50"
      )}
      onClick={onToggle}
      title={photo.file.name}
      type="button"
    >
      <img
        alt=""
        className="h-full w-full object-cover"
        src={photo.thumbnail}
      />
      <VideoBadge photo={photo} />
      {isKept && (
        <div className="bg-primary text-primary-foreground absolute top-1 right-1 rounded-full p-0.5">
          <Check className="size-3" />
        </div>
      )}
      {isSuggested && (
        <Badge className="absolute top-1 left-1" variant="secondary">
          Sharpest
        </Badge>
      )}
    </button>
  );
}
