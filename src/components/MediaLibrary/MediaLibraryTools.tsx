import { CalendarDays, CopyCheck } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { AnalyzePhotosNotice } from "./AnalyzePhotosNotice";
import { ArrangeByDateDialog } from "./ArrangeByDateDialog";
import { DuplicatesDialog } from "./DuplicatesDialog";

interface MediaLibraryToolsProps {
  onArranged: () => void;
  onPhotosRemoved: (photoIds: string[]) => void;
  photoIds: string[];
  selectedPhotoIds: Set<string>;
}

export function MediaLibraryTools({
  onArranged,
  onPhotosRemoved,
  photoIds,
  selectedPhotoIds,
}: MediaLibraryToolsProps) {
  const [isArrangeOpen, setArrangeOpen] = useState(false);
  const [isDuplicatesOpen, setDuplicatesOpen] = useState(false);

  if (photoIds.length === 0) return null;

  const arrangeIds =
    selectedPhotoIds.size > 0
      ? photoIds.filter((id) => selectedPhotoIds.has(id))
      : photoIds;

  return (
    <div className="space-y-3">
      <AnalyzePhotosNotice />
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => setArrangeOpen(true)}
          size="sm"
          variant="outline"
        >
          <CalendarDays />
          {selectedPhotoIds.size > 0
            ? "Arrange selected by date"
            : "Arrange all by date"}
        </Button>
        <Button
          onClick={() => setDuplicatesOpen(true)}
          size="sm"
          variant="outline"
        >
          <CopyCheck />
          Find duplicates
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
        onRemoved={onPhotosRemoved}
        open={isDuplicatesOpen}
      />
    </div>
  );
}
