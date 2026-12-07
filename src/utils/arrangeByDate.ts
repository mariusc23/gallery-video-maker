import type {
  AspectRatioId,
  CollageLayout,
  Photo,
  Slide,
  SlideCaption,
} from "@/types";

import { frameAspect, layoutsForAspect } from "@/data/layouts";

import type { SlotFrame, SlotLook } from "./slotBoxes";

import { isVideo } from "./clipTiming";
import { getInitialSlotCrop, slotAspectRatio } from "./cropUtils";
import { orderPhotosForSlots } from "./faces";
import { type Place, placeLabel, type PlaceLookup } from "./places";
import { makeTitleSlide } from "./titleSlides";

export interface ArrangeContext {
  aspectRatio: AspectRatioId;
  createId: () => string;
  locale?: string;
  look: SlotLook;
  placeAt?: PlaceLookup;
  timeZone?: string;
}

export interface ArrangeOptions {
  eventGapMs: number;
  maxPerCollage: number;
  momentGapMs: number;
  titlePerDay: boolean;
  titlePerPlace: boolean;
  titlePlacement: TitlePlacement;
}

export interface CollagePlan {
  layout: CollageLayout;
  photos: Photo[];
}

export interface TimedPhoto {
  photo: Photo;
  time?: number;
}

// Where a day or place title goes: on a plain slide of its own, on a blurred
// copy of the next slide, or over the next slide.
export type TitlePlacement = "blurred" | "overlay" | "slide";

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export const DEFAULT_ARRANGE_OPTIONS: ArrangeOptions = {
  eventGapMs: 3 * HOUR,
  maxPerCollage: 4,
  momentGapMs: 2 * MINUTE,
  titlePerDay: true,
  titlePerPlace: false,
  titlePlacement: "slide",
};

const PHOTO_DURATION = 90;
const TITLE_DURATION = 60;
const TRANSITION = { duration: 15, type: "fade" } as const;
// Mean of |ln(photo aspect / slot aspect)| that a collage may crop. ln(1.57)
// keeps about two thirds of each photo.
const MAX_COLLAGE_CROP = 0.45;
// Cost of one more slide, so that photos of one moment share a slide when
// the crop is small.
const SLIDE_COST = 0.35;

export function arrangeByDate(
  photos: Photo[],
  options: ArrangeOptions,
  context: ArrangeContext
): Slide[] {
  const aspect = frameAspect(context.aspectRatio);
  const layouts = layoutsForAspect(context.aspectRatio);
  const ordered = captureOrder(photos);
  const times = ordered
    .map((item) => item.time)
    .filter((time) => time !== undefined);
  const withYear =
    new Set(times.map((time) => yearOf(time, context.timeZone))).size > 1;

  const events = splitByGap(ordered, options.eventGapMs);
  const places = events.map((event) =>
    context.placeAt ? commonPlace(event, context.placeAt) : undefined
  );
  const withCountry =
    new Set(places.flatMap((place) => (place ? [place.country] : []))).size > 1;
  const label = (place: Place) =>
    placeLabel(place, withCountry, context.locale);

  const slides: Slide[] = [];
  let pendingTitle: SlideCaption | undefined;
  const addTitle = (text: string, subtitle?: string) => {
    if (options.titlePlacement === "slide") {
      slides.push(titleSlide(titleCaption(text, subtitle), context.createId()));
    } else {
      pendingTitle = titleCaption(text, subtitle);
    }
  };
  let lastDay: string | undefined;
  let lastPlace: string | undefined;
  for (const [index, event] of events.entries()) {
    const start = event[0].time;
    const place = places[index];
    let placeNamed = false;
    if (options.titlePerDay && start !== undefined) {
      const day = dayKey(start, context.timeZone);
      if (day !== lastDay) {
        addTitle(
          formatDayTitle(start, { ...context, withYear }),
          place && label(place)
        );
        placeNamed = place !== undefined;
        lastDay = day;
      }
    }
    const placeKey = place && `${place.name}|${place.country}`;
    if (
      options.titlePerPlace &&
      place &&
      placeKey !== lastPlace &&
      !placeNamed
    ) {
      addTitle(label(place));
    }
    if (placeKey) lastPlace = placeKey;
    for (const moment of splitByGap(event, options.momentGapMs)) {
      for (const plan of planMoment(
        moment.map((item) => item.photo),
        layouts,
        aspect,
        options.maxPerCollage
      )) {
        const slide = photoSlide(
          plan,
          { aspect, look: context.look },
          context.createId()
        );
        if (!pendingTitle) {
          slides.push(slide);
        } else if (options.titlePlacement === "overlay") {
          slides.push({ ...slide, caption: pendingTitle });
        } else if (plan.photos.some(isVideo)) {
          slides.push(titleSlide(pendingTitle, context.createId()), slide);
        } else {
          slides.push(
            blurredTitleSlide(slide, pendingTitle, context.createId()),
            slide
          );
        }
        pendingTitle = undefined;
      }
    }
  }
  return slides;
}

// Photos without a capture time take the time of the nearest earlier import
// (or the first known time), so they stay next to the photos they came with.
export function captureOrder(photos: Photo[]): TimedPhoto[] {
  const firstKnown = photos.find((photo) => photo.takenAt !== undefined);
  let previous = firstKnown?.takenAt;
  const timed = photos.map((photo, index) => {
    if (photo.takenAt !== undefined) previous = photo.takenAt;
    return { index, photo, time: photo.takenAt ?? previous };
  });
  return timed
    .sort((a, b) => (a.time ?? 0) - (b.time ?? 0) || a.index - b.index)
    .map(({ photo, time }) => ({ photo, time }));
}

export function chooseLayout(
  photos: Photo[],
  layouts: CollageLayout[],
  aspect: number
): (CollagePlan & { cost: number }) | undefined {
  let best: (CollagePlan & { cost: number }) | undefined;
  for (const layout of layouts) {
    if (layout.photoCount !== photos.length) continue;
    const ordered = orderPhotosForSlots(photos, layout.slots, aspect);
    const cost = ordered.reduce(
      (sum, photo, index) =>
        sum +
        Math.abs(
          Math.log(
            photo.aspectRatio / slotAspectRatio(layout.slots[index], aspect)
          )
        ),
      0
    );
    if (!best || cost < best.cost) best = { cost, layout, photos: ordered };
  }
  return best;
}

export function formatDayTitle(
  time: number,
  options: { locale?: string; timeZone?: string; withYear?: boolean } = {}
): string {
  return new Intl.DateTimeFormat(options.locale, {
    day: "numeric",
    month: "long",
    timeZone: options.timeZone,
    weekday: "long",
    year: options.withYear ? "numeric" : undefined,
  }).format(time);
}

// Splits the photos into the fewest slides that crop little, keeping the
// capture order. Videos always get their own slide.
export function planMoment(
  photos: Photo[],
  layouts: CollageLayout[],
  aspect: number,
  maxPerCollage: number
): CollagePlan[] {
  const plans: CollagePlan[] = [];
  let run: Photo[] = [];
  const flush = () => {
    plans.push(...planRun(run, layouts, aspect, maxPerCollage));
    run = [];
  };
  for (const photo of photos) {
    if (isVideo(photo)) {
      flush();
      plans.push({ layout: singleLayout(layouts), photos: [photo] });
    } else {
      run.push(photo);
    }
  }
  flush();
  return plans;
}

// A photo without a time starts its own group, because nothing shows that it
// belongs with its neighbors.
export function splitByGap(items: TimedPhoto[], gapMs: number): TimedPhoto[][] {
  const groups: TimedPhoto[][] = [];
  let previous: TimedPhoto | undefined;
  for (const item of items) {
    const joins =
      previous?.time !== undefined &&
      item.time !== undefined &&
      item.time - previous.time <= gapMs;
    if (joins) {
      groups[groups.length - 1].push(item);
    } else {
      groups.push([item]);
    }
    previous = item;
  }
  return groups;
}

// The next slide, blurred, as the background of its title. A video does not
// play behind a title, so a slide with a video gets a plain title slide.
function blurredTitleSlide(
  next: Slide,
  caption: SlideCaption,
  id: string
): Slide {
  return {
    ...next,
    blurred: true,
    caption,
    duration: TITLE_DURATION,
    id,
    transition: { ...TRANSITION },
  };
}

// The place where most of the photos with a location were taken.
function commonPlace(
  event: TimedPhoto[],
  placeAt: PlaceLookup
): Place | undefined {
  const counts = new Map<string, { count: number; place: Place }>();
  for (const { photo } of event) {
    const place = photo.location && placeAt(photo.location);
    if (!place) continue;
    const key = `${place.name}|${place.country}`;
    const entry = counts.get(key) ?? { count: 0, place };
    entry.count++;
    counts.set(key, entry);
  }
  let best: undefined | { count: number; place: Place };
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  return best?.place;
}

function dayKey(time: number, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(time);
}

function photoSlide(plan: CollagePlan, frame: SlotFrame, id: string): Slide {
  return {
    duration: PHOTO_DURATION,
    id,
    layoutId: plan.layout.id,
    photoIds: plan.photos.map((photo) => photo.id),
    slotCrops: plan.photos.map((photo, index) =>
      getInitialSlotCrop(
        photo,
        slotAspectRatio(plan.layout.slots[index], frame.aspect, frame.look)
      )
    ),
    transition: { ...TRANSITION },
  };
}

function planRun(
  photos: Photo[],
  layouts: CollageLayout[],
  aspect: number,
  maxPerCollage: number
): CollagePlan[] {
  const single = singleLayout(layouts);
  const best: { cost: number; plan: CollagePlan[] }[] = [{ cost: 0, plan: [] }];
  for (let end = 1; end <= photos.length; end++) {
    best[end] = { cost: Infinity, plan: [] };
    for (let size = 1; size <= Math.min(maxPerCollage, end); size++) {
      const chunk = photos.slice(end - size, end);
      const choice =
        size === 1
          ? chooseLayout(chunk, [single], aspect)
          : chooseLayout(chunk, layouts, aspect);
      if (!choice) continue;
      if (size > 1 && choice.cost / size > MAX_COLLAGE_CROP) continue;
      const cost = best[end - size].cost + choice.cost + SLIDE_COST;
      if (cost < best[end].cost) {
        best[end] = {
          cost,
          plan: [...best[end - size].plan, choice],
        };
      }
    }
  }
  return best[photos.length].plan.map(({ layout, photos }) => ({
    layout,
    photos,
  }));
}

function singleLayout(layouts: CollageLayout[]): CollageLayout {
  return (
    layouts.find((layout) => layout.id === "single") ??
    layouts.find((layout) => layout.photoCount === 1) ?? {
      aspectRatio: 16 / 9,
      id: "single",
      name: "Single Photo",
      photoCount: 1,
      slots: [{ height: 100, id: "1", width: 100, x: 0, y: 0 }],
    }
  );
}

function titleCaption(text: string, subtitle?: string): SlideCaption {
  return {
    emphasis: "title",
    position: "center",
    text,
    ...(subtitle ? { subtitle } : {}),
  };
}

function titleSlide(title: SlideCaption, id: string): Slide {
  const { emphasis: _emphasis, ...caption } = title;
  return makeTitleSlide(caption, {
    duration: TITLE_DURATION,
    id,
    transition: { ...TRANSITION },
  });
}

function yearOf(time: number, timeZone: string | undefined): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric" }).format(
    time
  );
}
