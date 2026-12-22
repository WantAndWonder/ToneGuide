# ToneGuide

**See exactly where every shade goes.**

ToneGuide turns a reference photo into named tonal bands for black-and-grey tattoo work, painting and illustration. Run it in a browser without an account. The app is static and works offline after its first complete production load.

**Live demo** — Replace `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/` with your Pages URL after deployment.

![ToneGuide with a marble reference, split preview and three sample buttons](docs/start-desktop.jpg)

## Make your first guide

1. **Start with a photo.** Choose Upload image, drop a JPG, PNG or WebP on the window or paste an image from your clipboard. HEIC/HEIF also works when the browser can decode it. Try Marble bust, Rose or Tiger without a file.
2. **Prepare the values.** Edit previews the adjusted luminance. Crop from the edges, rotate clockwise, invert, stretch contrast, or change brightness, contrast, gamma and blur. Original displays the unedited working copy. Vectorize applies your edits.
3. **Choose 2–12 divisions.** The default six use BLK, 50%, 25%, 10%, 5% and SKIN. Recommended maps them to greys. The default gradient map is Blue. Try Violet, Vivid, Greyscale, Warm, Cool or High contrast using the swatches on the start screen. Your selection carries into the next image. In the editor, open Custom colours to change any swatch. Choosing a new preset or changing the number of divisions clears custom colours. Existing projects keep their saved palettes. Drag the band thresholds to move the boundaries. To adjust a crowded stop, select it by number and use the minus or plus button.
4. **Name your tones.** Type directly into a row. Percentages accept 0–100, including fractional values. Out-of-range entries revert on blur. Duplicate values show a warning. A matching numeric name follows the percentage until you give it another name. The guide displays the name or, if blank, the percentage. The eye mutes a band and the target isolates it.
5. **Read the map.** Numbers places labels in larger regions and uses leader lines for narrow shapes. Adjust label density to reduce clutter. Lines draws white contours with a dark edge and optional leaders. Focus highlights one tone in orange. Tap an area, row or chip to select it. All restores every tone and Numbers. Toggle Tone Guide off for a clean preview.
6. **Paint from the reference.** Select Paint to hide the tools. Switch between Photo, Guide and Focus. Pick a transfer grid with 3–12 squares along the long edge. Use Mirror to check proportions. Tap anywhere on the image, or focus the canvas and press Enter to sample its centre. Read the original pixel colour, its value from 0 (black) to 10 (white) and the corresponding tone after edits. Keep awake asks supported devices to leave the screen on while painting. Exit paint releases it.
7. **Compare and export.** Drag Split view across the image to compare the reference on the left with the result on the right. Open Export to save, copy or share. Save settings separately for reuse with another image.

![The working canvas with six tones, labels and the editing panel](docs/studio-desktop.jpg)

![Paint mode with a transfer grid and a sampled value](docs/paint-desktop.jpg)

[See Focus on a phone](docs/focus-phone.jpg)

### Moving around

- Pinch, use the mouse wheel, or press the zoom buttons. Drag to pan when zoomed. Double-click or double-tap to toggle magnification. Reset view fits the photo again. 100% means fitted to the available space.
- On a phone, swipe the sheet handle up or down or tap to cycle through three heights. Scroll inside Tools for the tone list. The tone buttons fit in one row. When space is tight, a labelled picker gives access to every tone. On a tablet or wide phone, close the tools panel to give the canvas more space and press Tools to reopen it.
- With the canvas focused, use + and − to zoom, arrows to pan and 0 to fit. Tab to a slider, threshold or divider and adjust with the arrow keys. Home and End move to its limits. Select tones from the keyboard using the chips. Escape closes dialogs.

### Files and export choices

| Option                | What you get                                                                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save guide PNG        | The current preview at working resolution. Includes the guide, visibility, active split and any crop shown. Pan and zoom affect inspection and label scale. The full image is saved without editor handles. |
| Clean bands PNG       | All bands in the selected palette, without hidden tones, labels, focus or split effects.                                                                                                                    |
| Printable stencil PNG | Black band boundaries on white. Set paper size and print scale in your print dialog.                                                                                                                        |
| Guide SVG             | Editable paths grouped by tone. Includes enabled labels as text, contours or Focus. Always saves the complete map without the reference photo or comparison split.                                          |
| Clean bands SVG       | One editable compound path per tone in the chosen palette.                                                                                                                                                  |
| Printable stencil SVG | Black vector outlines on a white background.                                                                                                                                                                |
| Copy image or Share   | Guide PNG through browser clipboard or system share, when available. Share falls back to download.                                                                                                          |
| Settings JSON         | A versioned recipe with edits, boundaries, labels and view choices. Import from the tools panel. Does not contain the picture.                                                                              |

Select Vectorize to export a processed guide PNG. Original, Edit and Paint’s Photo view save their respective previews as PNG. Original uses full uncropped geometry. The transfer grid and sample marker are display aids. Mirroring applies to both file formats until you exit Paint. Paint controls are temporary. Project settings, including custom palettes, persist.

## Privacy and local projects

**Images never leave your device. All processing happens locally in your browser.** ToneGuide has no upload endpoint, analytics, account system, cloud sync or runtime CDN. The browser fetches the app and its bundled assets from the static host. Copying, downloading and using the system share sheet are explicit user actions. Your chosen destination controls a copy you share.

Each import creates a project. The browser saves a downscaled PNG, thumbnail, dimensions, name and settings in IndexedDB. Reopening the same site restores the active project. New returns to the start screen and keeps previous work in Projects. Clear project asks for confirmation. The service worker only caches bundled site files.

Use a private device for private references. Anyone with access to the same browser profile may open recent work. A different browser, origin, installation or site path may have separate storage. Private browsing, clearing site data and storage quotas can remove or prevent saves. Keep originals and export important settings and results.

## Local development

Install Node.js 24 with npm. In the directory containing `package.json`, run

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. For a reproducible locked installation use `npm ci`. To build and serve the production version, run

```sh
npm run build
npm run preview
```

The output is `dist/`. Serve it over HTTP locally or HTTPS in production. Opening index.html directly from disk will not load modules and workers correctly. Service worker registration is disabled during development.

### Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

With Chrome already installed, use `CHROME_CHANNEL=chrome npm run test:e2e` on macOS or Linux to skip the browser download. Playwright starts a production preview on port 4173 under `/toneguide/`. Stop any unrelated server on that port first.

Vitest checks all 512 binary 3×3 masks against rasterized SVG, synthetic gradients, ordered thresholds, palette luma, region placement, contours, dimensions and settings imports. Playwright checks browser file input, paste, drag and drop, a 4000 × 3000 JPEG made from the tiger sample, network traffic, touch gestures, split pixels, colour picking, mirroring, PNG and SVG downloads, project recovery and offline reload. The device tests use Chrome emulation. For a manual privacy check, monitor the Network tab during import and editing. Only static app and sample resources should appear. After the first production load, switch the browser offline, reload and try another file.

### Visual system and performance

The ToneGuide pizza mark transitions from square pixels to smooth shading. The interface uses Inter. The surface, text, focus, shadow and accent tokens share a blue hue in `src/styles.css`. Roboto Mono supplies the slashed zero in code and numeric readouts. Photographs, the orange isolation colour and optional false-colour maps have their own colours. Decorative fades follow a smoothstep curve. The threshold scale uses exact greys for accurate picking.

Reduced-motion preferences disable optional transitions. If the browser reports a frame slower than 1/24 second during an optional effect, the current tab disables those effects for the rest of the page session. This cannot control display hardware or browser scheduling. To inspect actual frame intervals, start `npm run preview` and run `node scripts/frames.mjs` in a second terminal. Set `PREVIEW_URL` if you use another preview port or path.

### Sharing links

The 1200 × 630 [share preview](public/toneguide-preview.jpg) uses only the built-in portrait. The Pages workflow passes its configured public address to the build via [configure-pages](https://github.com/actions/configure-pages/blob/v5/action.yml). For another static host, set `SITE_URL` to the full public root of the app, including its folder, before running `npm run build`. Vercel and Netlify builds also check the host's production URL. Without a public address the HTML uses relative URLs, which some social crawlers cannot resolve. After changing the design or bundled artwork, run `npm run samples`, `npm run social`, then `npm run build` to refresh the previews.

## Publish on GitHub Pages

### Upload the ready-to-use site

1. Extract **ToneGuide-static.zip**. In GitHub, create an empty public repository for the site. Use a repository name such as `toneguide`.
2. Choose **uploading an existing file** or **Add file → Upload files**. Drag in the extracted contents, including the folders. Check that `index.html` and `sw.js` are at the top level. Commit the files to `main`.
3. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then **main** and **/(root)**. Save and wait for the Pages deployment to finish.
4. Use **Visit site** on the Pages screen. Open a sample and try Export. Keep the separate source ZIP if you plan to change the app.

### Publish the editable source with GitHub Actions

Use this option for automatic builds and a sharing image with an absolute URL. Start with a separate repository for the source.

1. Sign in to GitHub. If you are viewing this repository on GitHub, click **Fork**, choose your account, name the repository and click **Create fork**. Keep the main branch. A public repository is the simplest option.
2. If starting from local files instead, use **GitHub Desktop → File → Add Local Repository** and select the ToneGuide repository. If using a source ZIP, extract it first and create a repository in the extracted folder. Commit the app files and use **Publish repository**. Check that `.github/workflows/deploy.yml` is included. Never publish private photos or reference material.
3. Open the repository on GitHub. Under **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
4. Open **Actions** and enable workflows if prompted on your fork. Select **Publish ToneGuide → Run workflow**, choose **main**, then click **Run workflow**. The workflow also runs on pushes to main. If a first run started before Pages was enabled, rerun it now.
5. Wait for the build and deploy jobs to turn green. Open the link in the deploy job or **Settings → Pages → Visit site**. Test a sample and reload once online before trying offline.

The [workflow](.github/workflows/deploy.yml) installs locked dependencies, runs lint and unit tests, typechecks, builds and publishes only `dist/`. It uses GitHub's built-in token with permission to deploy to Pages. No personal token or app secret is required. Vite uses a relative base, so renaming a project requires no config changes. See [GitHub's Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) for deployment configuration.

**Vercel** — Import the repository and use the Vite preset with Node 24, `npm run build` and output directory `dist`.

**Netlify** — Import the repository, set Node 24, build with `npm run build` and publish `dist`. For a manual static deployment, drag the built dist folder to the deploy page. Neither host needs functions, environment variables or a rewrite rule.

### Install and work offline

Open the deployed HTTPS URL. Let the first load finish so the worker can cache the app, font and all three samples.

- **iPhone or iPad** — Open in Safari, choose Share, then Add to Home Screen and Add. Choose Open as Web App if offered.
- **Android** — In Chrome, open the browser menu and choose Install app or Add to Home screen.
- **Desktop** — Use the install icon or install command in a supporting Chrome or Edge browser. If no install action appears, bookmark the URL.

For updates, reconnect, close all open ToneGuide windows and reopen the site after the updated worker has finished installing.

## Design, assumptions and limits

- Vite, React, TypeScript and Tailwind render the interface. A module Web Worker uses Canvas 2D and OffscreenCanvas to decode and process images. New renders supersede stale work. The original file stays unchanged. The working image fits within 2048 pixels on its longest side. Smaller photos keep their dimensions. Transparency is flattened onto white.
- Rec. 709 coefficients weight the decoded RGB channels. A two-pixel blur reduces noise by default. Set Blur to zero for crisp line art. Default boundaries follow a perceptual power curve. Changing division count regenerates the tone rows and stops. Percentages are editable mixing notes and do not change pixel boundaries or predict healed ink or paint colour.
- One byte per pixel stores the band ID for all masks. Connected components use a sample grid up to 512 pixels per side. Labels prefer interior points near the centroid. Very small regions and overlapping labels are skipped. A density cap depends on display scale. Fine texture can create many contour lines. Try blur or fewer divisions. SVG export follows the exact pixel boundaries of each band, including holes. Detailed textures can produce large files. PNG exports use the working pixel resolution.
- Palette tests check increasing brightness under ordinary and approximate colour-vision simulations. They cannot guarantee every colour pair is distinguishable. Names, numbers, contours and the greyscale palette offer alternatives.
- Use a current browser with module workers, OffscreenCanvas 2D and createImageBitmap. HEIC decoding depends on the browser and device. Clipboard, offline installation and file sharing depend on browser support, permissions and a secure context. Large originals still require memory during decode. This app does not include a HEIC converter or a legacy browser fallback.
- The monochrome [sample artwork](ARTWORK.md) was created with the built-in image generator. Canvas draws a light falloff on each sample and generates the lightweight comparison previews. Rebuild previews with `npm run samples` after installing Playwright Chromium. Run `node scripts/icons.mjs` to regenerate app icons from the SVG mark.

## Roadmap

- Undo and redo for tone edits and threshold changes.
- Named settings presets and a printable palette key.
- Additional physical phone and tablet testing, including stylus input.

## Licence

[MIT](LICENSE). Bundled library, font and icon notices are in [third-party notices](public/THIRD-PARTY.txt). See [Contributing](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
