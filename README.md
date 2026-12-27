# Gallery Video Maker

Gallery Video Maker turns photos and video clips into a slideshow video. It
runs in the browser and keeps your media on your device: nothing is uploaded.

- Collage layouts for one or more photos per slide
- Transitions: fade, slide, zoom, gentle zoom, blur and rotate
- Face-aware crops (MediaPipe face detection, on device) and pan and zoom
  motion
- Trim, mute and speed (¼× to 4×) for video clips
- Captions and title slides, with day titles and place names
- Music, with beat detection to fit slides to the beat
- Themes that set the pace, motion and look in one step
- HEIC/HEIF photos, decoded on device when the browser cannot show them
- Export to MP4 or WebM, or to a Final Cut Pro project (`.fcpxmld` bundle in
  a zip file)
- Projects save to `.gallery` files and autosave in the browser
- Installs as a PWA that works offline and opens `.gallery`, image and video
  files

## Browser support

Use a recent Chromium-based browser (Chrome, Edge) for the full feature set.
The app needs a secure context (`https://` or `localhost`).

- **WebCodecs** decodes video clips (through Mediabunny). A clip that the
  browser cannot decode is skipped on import.
- **WebCodecs `VideoEncoder`** encodes MP4 (H.264) or WebM (VP9/VP8) frame
  by frame in a worker and streams the file to the place you pick. Without
  it, export records in real time with `MediaRecorder` and leaves out the
  sound of video clips.
- **File System Access API** (`showSaveFilePicker`, `showOpenFilePicker`)
  saves a project in place and keeps a recent projects list. Without it,
  projects download as files and open from a file input.
- **Origin private file system and Web Locks** autosave the open project and
  restore it after the window closes. Without them, there is no autosave.

## Development

Node comes from [mise](https://mise.jdx.dev) (`mise.toml`).

The UI components come from [partake](https://partake.m23.io), whose packages
are private on GitHub Packages. `npm ci` needs a token with `read:packages` in
`~/.npmrc`:

```
//npm.pkg.github.com/:_authToken=<token>
```

```bash
mise install
mise exec -- npm ci
mise exec -- npm run dev          # Development server
mise exec -- npm run build        # Type check and production build
mise exec -- npm run preview      # Serve the production build
mise exec -- npm run lint         # ESLint
mise exec -- npm run lint:fix     # ESLint with fixes
mise exec -- npm run format       # Prettier
mise exec -- npm run format:check # Prettier check
```

## Tests

```bash
mise exec -- npm test             # Unit tests (Vitest, Node)
mise exec -- npm run test:browser # Preview and export parity tests
```

The browser tests run in headless Chromium through Playwright. They draw the
same slides with the preview (Remotion) and the export (`CanvasRenderer`)
renderers and compare the pixels. Install the browser once with
`mise exec -- npx playwright install chromium`.

CI (`.github/workflows/ci.yml`) runs lint, the format check, the build and
both test suites on pull requests and on pushes to `main`. It reads the partake
packages with the repository secret `GH_PACKAGES_TOKEN`.

## Deployment

The app deploys to Cloudflare Workers as static assets (`wrangler.toml`).
The build uses `@cloudflare/vite-plugin`, which writes the deploy config to
`dist/`:

```bash
mise exec -- npm run build
mise exec -- npx wrangler deploy
```

## Place names

Title slides can name the place where photos were taken. The names come from
`src/data/places.json`, which is built from [GeoNames](https://www.geonames.org)
data (CC BY 4.0) and stays on the device. To rebuild it, run
`mise exec -- npm run build:places`.
