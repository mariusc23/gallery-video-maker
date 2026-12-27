import { Button } from "@mariusc23/react/button";
import { CalendarDays, CopyCheck } from "lucide-react";
import { useState } from "react";

import { setMediaSelection, useWorkspace } from "@/app/workspace";

import { AnalyzePhotosNotice } from "./AnalyzePhotosNotice";
import { ArrangeByDateDialog } from "./ArrangeByDateDialog";
import { DuplicatesDialog } from "./DuplicatesDialog";

interface MediaLibraryToolsProps {
  onArranged: () => void;
  photoIds: string[];
  selectedPhotoIds: Set<string>;
}

export function MediaLibraryTools({
  onArranged,
  photoIds,
  selectedPhotoIds,
}: MediaLibraryToolsProps) {
  const [isArrangeOpen, setArrangeOpen] = useState(false);
  const [isDuplicatesOpen, setDuplicatesOpen] = useState(false);

  const arrangeIds =
    selectedPhotoIds.size > 0
      ? photoIds.filter((id) => selectedPhotoIds.has(id))
      : photoIds;

  const handleRemoved = (removedIds: string[]) => {
    const removed = new Set(removedIds);
    setMediaSelection(
      [...useWorkspace.getState().mediaSelection].filter(
        (id) => !removed.has(id)
      )
    );
  };

  return (
    <div className="space-y-2">
      <AnalyzePhotosNotice />
      <div className="grid grid-cols-2 gap-1.5">
        <Button
          onClick={() => setArrangeOpen(true)}
          size="sm"
          title={
            selectedPhotoIds.size > 0
              ? "Arrange the selected media by the date it was taken"
              : "Arrange all media by the date it was taken"
          }
          variant="secondary"
        >
          <CalendarDays />
          {selectedPhotoIds.size > 0 ? "Arrange selected" : "Arrange by date"}
        </Button>
        <Button
          onClick={() => setDuplicatesOpen(true)}
          size="sm"
          variant="secondary"
        >
          <CopyCheck />
          Duplicates
        </Button>
      </div>
      <ArrangeByDateDialog
        onArranged={onArranged}
        onOpenChange={setArrangeOpen}
        open={isArrangeOpen}
        photoIds={arrangeIds}
      />
      <DuplicatesDialog
        onOpenChange={setDuplicatesOpen}
        onRemoved={handleRemoved}
        open={isDuplicatesOpen}
      />
    </div>
  );
}
