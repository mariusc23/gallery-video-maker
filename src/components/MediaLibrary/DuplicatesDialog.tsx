import { Check } from "lucide-react";
import { useMemo, useState } from "react";

import type { Photo } from "@/types";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useGalleryStore } from "@/store/useGalleryStore";
import {
  DEFAULT_DUPLICATE_OPTIONS,
  type DuplicateOptions,
  findDuplicateGroups,
} from "@/utils/duplicates";

import { AnalyzePhotosNotice } from "./AnalyzePhotosNotice";
import { VideoBadge } from "./VideoBadge";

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
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Find duplicates</DialogTitle>
          <DialogDescription>
            Similar photos are grouped. The sharpest one is kept; click a photo
            to keep or remove it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <AnalyzePhotosNotice />

          <div className="flex items-center gap-3">
            <Label className="shrink-0">Match</Label>
            <Select
              onValueChange={(value) => setStrictness(value as Strictness)}
              value={strictness}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="exact">Exact copies</SelectItem>
                <SelectItem value="similar">Near duplicates</SelectItem>
                <SelectItem value="loose">Similar shots</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {groups.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              No duplicates found
            </p>
          ) : (
            groups.map((group) => (
              <div
                className="space-y-2 rounded-lg border p-3"
                key={group.keepId}
              >
                <div className="text-muted-foreground text-xs">
                  {group.photoIds.length} similar
                </div>
                <div className="grid grid-cols-5 gap-3">
                  {group.photoIds.map((photoId) => (
                    <DuplicateItem
                      isKept={isKept(photoId, group.keepId)}
                      isSuggested={photoId === group.keepId}
                      key={photoId}
                      onToggle={() => toggle(photoId, group.keepId)}
                      photo={photos[photoId]}
                    />
                  ))}
                </div>
              </div>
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
      className={cn(
        "relative aspect-square overflow-hidden rounded-md border-2 transition-all",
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
          <Check className="h-3 w-3" />
        </div>
      )}
      {isSuggested && (
        <div className="bg-background/80 absolute top-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-medium">
          Sharpest
        </div>
      )}
    </button>
  );
}
