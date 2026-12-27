# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
mise exec -- npm run dev          # Start development server
mise exec -- npm run build        # TypeScript check + Vite build
mise exec -- npm run lint         # Run ESLint
mise exec -- npm run lint:fix     # Run ESLint with auto-fix
mise exec -- npm run format       # Format with Prettier
mise exec -- npm run format:check # Check formatting
mise exec -- npm test             # Unit tests (Node)
mise exec -- npm run test:browser # Preview/export pixel parity tests (headless Chromium)
mise exec -- npm run build:places # Rebuild src/data/places.json from GeoNames
```

## Architecture Overview

Gallery Video Maker is a React app for creating slideshow videos from photos with collage layouts, transitions, and face detection-based cropping.

### Tech Stack
- React 19 + TypeScript + Vite (rolldown-vite)
- Zustand for state management
- Remotion for video rendering/preview
- Tailwind CSS 4 + partake (`@mariusc23/react`, `@mariusc23/recipes`), the shared UI library built on Base UI
- MediaPipe for face detection
- dnd-kit for drag-and-drop

### Key Directories

- `src/components/` - React UI components organized by feature (Editor, Export, Layout, MediaLibrary, Preview, Timeline)
- `src/store/useGalleryStore.ts` - Central Zustand store, assembled from slices in `src/store/slices/`
- `src/remotion/` - Remotion video composition and slide rendering
- `src/export/` - Canvas-based video export logic
- `src/utils/` - Utilities for face detection, cropping, photo processing
- `src/data/layouts.ts` - 14 predefined collage layout definitions
- `src/types/index.ts` - Core TypeScript types (Photo, Slide, Layout, etc.)

### Rendering

Preview (Remotion components) and export (`CanvasRenderer`) are two renderers. Shared geometry lives in `src/utils/` (`framing.ts`, `slotBoxes.ts`, `drawBackdrop.ts`, `drawCaption.ts`); add new visual features there and cover them in `src/export/renderParity.browser.test.ts`.

### Data Flow

1. Photos uploaded → stored in Zustand with face detection results
2. Slides created → reference photo IDs, layout ID, crop configs, transitions
3. Preview → Remotion renders slides with transitions
4. Export → Canvas-based rendering to video file

### State Management Pattern

The Zustand store uses selector pattern for performance:
```typescript
const photos = useGalleryStore((state) => state.photos);
const addPhotos = useGalleryStore((state) => state.addPhotos);
```

### UI Components

Buttons, dialogs, selects, sliders, menus and toasts come from partake. Import them directly from `@mariusc23/react/<name>` and `cn` from `@mariusc23/recipes/utils`. Do not wrap or copy them. The docs are at https://partake.m23.io.

- `src/index.css` imports partake's styles. Use its tokens (`bg-card`, `text-muted-foreground`, `text-destructive`, `chart-3` for music), not palette colors. The colors and fonts of the video are content: they stay in `src/data/` and `src/remotion/`.
- `src/components/Layout/` has the parts that partake does not have: `OptionSwitch` (full-width segmented control from an options list), `Panel` with its fields, `DropButton` and `ResizeHandle`.
- partake is built on Base UI, not Radix. Use `render`, not `asChild`. `Select` needs `items` to show labels.
- Start an undo gesture on a slider with `onPointerDownCapture`. Base UI sets the first value in its own `pointerdown` handler, before the event bubbles.
- Give a `Slider` its `label` and `formatValue`. Do not put it in a `Field`.
- Ask a yes or no question with `confirm()` from `@mariusc23/react/alert-dialog`.
- Show a toast with `showToast` or `notifyChange` from `src/app/`.

## Code Style

- ESLint with Perfectionist plugin enforces natural alphabetical ordering for imports, object keys, and type properties
- Prettier with Tailwind plugin for class ordering
- Props and object properties are sorted alphabetically by the linter
