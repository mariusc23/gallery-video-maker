import { Type } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useGalleryStore } from "@/store/useGalleryStore";

export function AddTitleSlideButton() {
  const currentSlideId = useGalleryStore((state) => state.currentSlideId);
  const insertTitleSlide = useGalleryStore((state) => state.insertTitleSlide);
  const setPlayheadFrame = useGalleryStore((state) => state.setPlayheadFrame);

  const handleClick = () => {
    const id = insertTitleSlide(currentSlideId);
    const { slides } = useGalleryStore.getState();
    const index = slides.findIndex((slide) => slide.id === id);
    const startFrame = slides
      .slice(0, index)
      .reduce((sum, slide) => sum + slide.duration, 0);
    setPlayheadFrame(startFrame);
  };

  return (
    <Button
      className="h-7 px-2 text-xs"
      onClick={handleClick}
      size="sm"
      title={
        currentSlideId
          ? "Add a title slide after the current slide"
          : "Add a title slide at the end"
      }
      variant="outline"
    >
      <Type className="mr-1 h-3 w-3" />
      Title
    </Button>
  );
}
