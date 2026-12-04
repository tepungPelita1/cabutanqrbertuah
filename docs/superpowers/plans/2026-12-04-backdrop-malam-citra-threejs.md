# Backdrop Anugerah Malam Citra (Three.js) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline, full-screen 3D stage backdrop for the Saturday night session that rebuilds the approved design in Three.js, with four clickable slots and family videos played from a local folder.

**Architecture:** A stdlib Python server (`serve.py`) serves `app/` as static files, serves `videos/` with HTTP Range support, and answers `GET /api/videos` with the sorted video list. The page is plain ES modules (no build step): `scene.js` draws the 3D beach, `ui.js` owns the HTML slots and overlays, `videos.js` holds the pure title/sort logic, and `sfx.js` makes the Web Audio sounds. A `.bat` file starts the server and opens the browser in kiosk mode.

**Tech Stack:** Three.js r170 (`web/vendor/three.module.min.js`, already vendored), self-hosted Anton / Alfa Slab One / Poppins woff2 (`web/vendor/fonts/`), Python 3.12 stdlib, Node 24 `node --test` for the pure JS module, Python `unittest` for the server.

**Spec:** The approved design page `malam-citra/design/index.html` (artifact https://claude.ai/artifact/BTXQkQ82Ya6CSRkFwx8JH4, version 1796395676-0e10) plus the decisions in this chat, summarised under Global Constraints.

## Global Constraints

- Look = the approved design (beach banner style): cream grid paper `#fbe8cc`, red `#d71f30` / dark red `#8e0f1c`, sun `#f6a623`, sea `#a9dfe2` / `#4fa8c2` / `#2a6fa3`; Anton title, Alfa Slab One cards and ribbon, Poppins small text. No purple/gold poster look.
- Fairy-light bulbs at the top have **no wire line** (the user asked to remove it).
- Title "ANUGERAH MALAM / CITRA"; ribbon "Hari Keluarga Selamat Legend 2026"; badge "MALAM SABTU 7.30 malam"; info card: Tempat "Pentas Utama", "Dewan Kg Sayang Resort, Sedili"; Masa "7.30 – 11.00 malam", "Sabtu, 6 Disember 2026". (Ribbon wording and date are still unconfirmed by the user; keep them in one `CONFIG` object in `ui.js` so they are a one-line change.)
- Slots, in order: Tayangan Video, Kategori Kumpulan (Video Keluarga Terbaik; Pakaian Keluarga Bertema Terbaik), Kategori Individu (Terpaling Mengikut Tema; Terpaling Sporting; Terpaling Lawak; Terpaling Havoc), Cabutan Bertuah → `https://qrbertuah.ajamlab.my` in a new tab.
- Clicking a category shows **only the category name**, large, plus burst and sound. No nominees or winners.
- Videos are read from `malam-citra/videos/` and never uploaded. Extensions: `.mp4 .webm .mov .m4v` (case-insensitive). Title = filename without extension and without a leading `NN ` / `NN-` / `NN_` number; sort by natural order of the filename.
- Runs fully offline: no CDN, no Google Fonts at runtime.
- Target 1920x1080 projector; must still be usable at 1280x720.
- Keys: `Esc` = back one level, `1`–`4` = open slot from the home screen, `F` = toggle fullscreen.
- Server binds `127.0.0.1` only, port `5577`; it never serves files outside `app/` and `videos/`.
- `prefers-reduced-motion`: stop the camera drift and wave motion, keep everything visible.

## Review Focus

1. Empty `videos/` folder (only `BACA SAYA.txt`): the video screen shows a friendly empty state naming the folder, not a blank grid. Test in Task 1 and Task 3.
2. Filenames with spaces, Malay words, brackets or `#`: URLs are encoded and the video still plays. Test in Task 1 (`quote`/`unquote` round-trip).
3. A `.mov` that the browser cannot decode: the player shows "Video ini tak boleh dimainkan dalam pelayar. Tukar ke MP4." instead of a black box. Test in Task 3 (manual check with a renamed text file).
4. Path traversal (`/videos/..%2Fserve.py`): returns 404. Test in Task 1.
5. Seeking in a long video: Range requests return `206` with correct `Content-Range`. Test in Task 1.

---

## File Structure

```
malam-citra/
  serve.py                  static + range + /api/videos server
  Mula Backdrop.bat         start server, open Chrome/Edge kiosk
  app/index.html            markup: canvas, title, badge, card, slots, overlay
  app/style.css             all CSS (ported from design/index.html)
  app/videos.js             pure: titleFromFile(), sortVideos()
  app/scene.js              Three.js beach scene, startScene(canvas, opts)
  app/ui.js                 CONFIG, navigation stack, overlays, keys
  app/sfx.js                Web Audio: ting(), drumroll()
  app/vendor/               copy of three.module.min.js + fonts/*.woff2
  videos/                   user's family videos (exists)
  tests/test_serve.py
  tests/videos.test.mjs
```

### Task 1: Local server with video list and Range

**Files:**
- Create: `malam-citra/serve.py`, `malam-citra/tests/test_serve.py`

**Interfaces:**
- Produces: `GET /` and `/<path>` → files under `app/`; `GET /videos/<name>` → file under `videos/` with Range support; `GET /api/videos` → `200 application/json` body `[{"file": "01 Keluarga Pak Long.mp4", "url": "/videos/01%20Keluarga%20Pak%20Long.mp4"}]` (only allowed extensions, natural-sorted). `make_server(root: Path, port: int) -> ThreadingHTTPServer`.

- [ ] **Step 1: Write failing tests** in `tests/test_serve.py` (start `make_server(tmp, 0)` in a thread over a temp tree):
  - `test_list_filters_and_sorts`: files `10 B.mp4`, `2 A.MP4`, `notes.txt`, `c.mov` → `[f["file"] for f in body] == ["2 A.MP4", "10 B.mp4", "c.mov"]`
  - `test_list_empty`: no videos → `body == []`
  - `test_url_encoding`: `"Keluarga (Pak Long) #1.mp4"` → GET of its `url` returns 200 and the same bytes
  - `test_range`: 1000-byte file, `Range: bytes=100-199` → status 206, `Content-Range == "bytes 100-199/1000"`, 100 bytes
  - `test_traversal_blocked`: `/videos/..%2Fserve.py` and `/../serve.py` → 404
- [ ] **Step 2:** Run `python -m unittest malam-citra/tests/test_serve.py -v` → FAIL (no module).
- [ ] **Step 3: Implement `serve.py`** on `http.server.ThreadingHTTPServer` + `SimpleHTTPRequestHandler`; resolve every path with `Path.resolve()` and require it to stay inside `app/` or `videos/`; handle a single `bytes=a-b` / `bytes=a-` range; natural sort key `[int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', name)]`. `__main__`: bind `127.0.0.1:5577`, print the URL.
- [ ] **Step 4:** Rerun the tests → 5 PASS.
- [ ] **Step 5: Commit** `feat(malam-citra): local server with video list and range`

### Task 2: Pure video-title module

**Files:**
- Create: `malam-citra/app/videos.js`, `malam-citra/tests/videos.test.mjs`

**Interfaces:**
- Produces: `export function titleFromFile(file: string): string`, `export function sortVideos(list: {file:string,url:string}[]): {file,url,title}[]`

- [ ] **Step 1: Failing tests** (`node --test`):
  - `titleFromFile("01 Keluarga Pak Long.mp4") === "Keluarga Pak Long"`
  - `titleFromFile("02-Mak_Ngah.MOV") === "Mak Ngah"` (underscores → spaces)
  - `titleFromFile("Keluarga 2026.mp4") === "Keluarga 2026"` (trailing number kept)
  - `titleFromFile(".mp4") === "Video"` (empty fallback)
  - `sortVideos` on `["10 B.mp4","2 A.mp4"]` → titles `["A","B"]`
- [ ] **Step 2:** `node --test malam-citra/tests/` → FAIL.
- [ ] **Step 3:** Implement. Leading number pattern `/^\d+\s*[-_ .]\s*/`.
- [ ] **Step 4:** Rerun → PASS.
- [ ] **Step 5: Commit** `feat(malam-citra): video title parsing`

### Task 3: Page shell, CSS, slots and overlays (2D, no 3D yet)

**Files:**
- Create: `app/index.html`, `app/style.css`, `app/ui.js`, `app/sfx.js`; copy `web/vendor/three.module.min.js` and `web/vendor/fonts/*.woff2` into `app/vendor/`

**Interfaces:**
- Consumes: `/api/videos`; `sortVideos()` from Task 2.
- Produces: `ui.js` exports `CONFIG` and `initUI({onReveal: () => void})`; `sfx.js` exports `ting()`, `drumroll(ms: number)` (both no-ops until the first user click unlocks audio).

- [ ] **Step 1:** Port markup and CSS from `design/index.html`: same title, badge, card, four slots, overlay views (list, reveal, video grid, player), back/home buttons. Replace Google Fonts with `@font-face` pointing at `vendor/fonts/`. Keep the SVG scene only as a fallback layer hidden when WebGL starts (Task 4).
- [ ] **Step 2:** Video grid fetches `/api/videos`; empty → message "Belum ada video. Letak fail dalam folder malam-citra\videos lalu tekan Muat semula." with a reload button. Player is a `<video controls autoplay>` filling the screen; `error` event → the Review Focus message. Video ends → return to the grid.
- [ ] **Step 3:** Keys per Global Constraints. Reveal plays `drumroll(900)` then `ting()` as the name pops.
- [ ] **Step 4: Verify** `python malam-citra/serve.py`, open `http://127.0.0.1:5577` at 1920x1080 and 1280x720: all four slots work, Esc/1–4/F work, empty folder message shows, a dropped-in sample MP4 plays and seeks, and a renamed `.txt → bad.mov` shows the error message.
- [ ] **Step 5: Commit** `feat(malam-citra): slots, overlays and video player`

### Task 4: Three.js beach scene

**Files:**
- Create: `app/scene.js`; Modify: `app/index.html` (add `<canvas id="stage3d">` behind the HTML layer)

**Interfaces:**
- Produces: `export function startScene(canvas: HTMLCanvasElement, opts: {reducedMotion: boolean}): {burst(): void, focus(on: boolean): void}`. `focus(true)` dims and blurs the scene while an overlay is open; `burst()` fires the confetti burst.

- [ ] **Step 1:** Orthographic-feeling perspective camera (fov 30) looking at layered planes: cream grid backdrop, sun disc with rotating ray mesh and cut stripes, two drifting clouds, two palm clusters swaying, fairy-light bulbs (emissive spheres, blinking, **no wire**).
- [ ] **Step 2:** Sea: three `PlaneGeometry` strips with vertex-shader sine waves in the three sea colours plus a dashed white line; fish (flat shapes with outline) bobbing and swimming across, lifebuoy, starfish, shell.
- [ ] **Step 3:** Slow camera drift (±2° yaw, ±1° pitch), sparkles as instanced quads, `burst()` as ~150 instanced particles with gravity. Cap `devicePixelRatio` at 1.5; pause rendering when `document.hidden`.
- [ ] **Step 4: Verify** at 1920x1080: steady ~60 fps in Chrome performance overlay on the user's laptop, title and slots stay readable over the scene, no WebGL errors in console; with reduced motion on, nothing moves except bulbs.
- [ ] **Step 5: Commit** `feat(malam-citra): three.js beach stage`

### Task 5: One-click launcher and hand-off

**Files:**
- Create: `malam-citra/Mula Backdrop.bat`, `malam-citra/BACA SAYA.md`

- [ ] **Step 1:** `.bat` starts `python serve.py` minimised, waits until port 5577 answers, then opens Chrome (fallback Edge) with `--kiosk --autoplay-policy=no-user-gesture-required http://127.0.0.1:5577`. Closing the server window stops it.
- [ ] **Step 2:** `BACA SAYA.md` in Malay: how to add videos, start, keys, how to change `CONFIG` text.
- [ ] **Step 3: Verify** double-click the `.bat` on a fresh boot of the folder: kiosk opens on the stage within 5 s; Alt+F4 exits.
- [ ] **Step 4: Commit** `feat(malam-citra): launcher and guide`
