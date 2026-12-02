# Plan: Redesign Easy Talk app icon across all platforms

- **Status:** ready for implementation
- **Date:** 2026-12-02
- **Repo:** `easy-talk` (`ru.easyoneweb.easytalk`)
- **Version:** minor bump `1.0.0 → 1.1.0`
- **Touches:** `assets/`, `assets/source/` (new), `scripts/` (new), `app.json`,
  `package.json`, `electron/forge.config.ts`, `electron/main.ts`, `CHANGELOG.md`,
  `docs/DEPLOYMENT.md`

## 1. Goal

Replace the current icon (an opaque black square with a neon bubble + microphone and the
text "Easy Talk") with a flat, single-symbol mark on a gradient — the icon language used
by **easy-code-remote** and **my-music-library** — and wire it correctly on iOS, Android,
Web, and Electron (macOS/Windows/Linux), including iOS 18 dark/tinted, Android
adaptive + monochrome, splash, notification, and tray.

Method: author **vector SVG masters** (gradient background, symbol glyph, monochrome
silhouette) and **generate all rasters deterministically** from them (vector source like
my-music-library; full platform coverage like easy-code-remote).

## 2. Resolved decisions

- **Concept:** single rounded **speech bubble** (flat white), no text, no microphone.
- **Palette (Option A, brand-blue continuity):** diagonal gradient
  `#5AC8FA → #0A84FF → #0055D4`; symbol `#FFFFFF`.
- **Method:** vector master SVG + generated PNG/ICO/ICNS set (committed).
- **Scope:** core (iOS/Android/Web/Electron launcher, adaptive layers, splash) **plus**
  desktop completeness (Windows `.ico`, DEB/RPM icon, per-platform tray), Android
  notification small icon, and iOS 18 dark/tinted variants.
- **Splash:** migrate to the documented **`expo-splash-screen` config plugin** (added via
  `npx expo install expo-splash-screen`); remove the legacy top-level `expo.splash` block
  (absent from the SDK 55 schema) and configure light + dark splash, pairing with the dark icon.
- **Version:** `expo.version` and `package.json` `version` → `1.1.0`; add
  `ios.buildNumber: "2"` and `android.versionCode: 2`.

## 3. Current-state defects (evidence)

- `assets/icon.png` == `assets/splash-icon.png` (MD5 `1ffa7c74…`); icon is opaque with text.
- `android-icon-foreground/background/monochrome.png` are **the same file** (MD5
  `f2b5a3dd…`) → adaptive icon is mis-wired; foreground is opaque, no real mono layer.
- No `assets/icon.ico`; Forge `packagerConfig.icon=assets/icon` has no Windows target.
- DEB/RPM makers set no icon; tray uses the 1024 px opaque `icon.png` resized at runtime.
- `ios.buildNumber` / `android.versionCode` absent; no `scripts/` dir; `expo-notifications`
  is a dependency but has no plugin entry; splash uses a legacy top-level `expo.splash`
  block not present in the SDK 55 app-config schema.

## 4. Design tokens (final)

| Token | Value |
|---|---|
| gradient stop 1 / 2 / 3 (light tile) | `#5AC8FA` / `#0A84FF` / `#0055D4` |
| gradient direction | diagonal top-left → bottom-right (Android VectorDrawable angle `315`) |
| symbol | `#FFFFFF`, flat fill, no gradient/shadow |
| dark tile background | `#0A2A4A → #001A33` (deep navy), white symbol |
| tinted tile (iOS) | grayscale `#8E8E93 → #48484A`, white symbol |
| Android `adaptiveIcon.backgroundColor` fallback | `#0A84FF` |
| splash background / glyph | light `#FFFFFF` + blue `#0A84FF` glyph; dark `#000000` + white glyph |
| notifications accent `color` | `#0A84FF` |
| notification small icon | white on transparent, 96×96 |

Geometry: master `1024×1024`, symbol centered, bounding box ≤ **660 px** (~64 % of canvas)
to stay inside the Android 66 dp safe zone; verify legibility at 16 px and in a circle mask.

## 5. Asset matrix

Source of truth (new): `assets/source/app-icon-background.svg` (full-bleed gradient with
color placeholders), `assets/source/app-icon-glyph.svg` (transparent symbol) and
`assets/source/app-icon-monochrome.svg` (silhouette). The generator composites a background
variant + glyph for tiles and renders the background **alone** for the Android background
layer (avoids double-drawing the symbol). Generated files are **committed**.

| File | Size(s) | Format | Alpha | Consumer |
|---|---|---|---|---|
| `assets/icon.png` | 1024² | PNG | no | iOS light (`ios.icon.light`), Electron Linux |
| `assets/icon-dark.png` **(new)** | 1024² | PNG | no | iOS `ios.icon.dark` |
| `assets/icon-tinted.png` **(new)** | 1024² | PNG | no | iOS `ios.icon.tinted` (grayscale) |
| `assets/android-icon-foreground.png` | 1024² | PNG | yes | `android.adaptiveIcon.foregroundImage` |
| `assets/android-icon-background.png` | 1024² | PNG | no | `android.adaptiveIcon.backgroundImage` |
| `assets/android-icon-monochrome.png` | 1024² | PNG | yes | `android.adaptiveIcon.monochromeImage` |
| `assets/notification-icon.png` **(new)** | 96² | PNG | yes (white) | `expo-notifications` plugin `icon` |
| `assets/splash-icon.png` | 1024² | PNG | yes (blue glyph) | `expo-splash-screen` plugin `image` (light) |
| `assets/splash-icon-dark.png` **(new)** | 1024² | PNG | yes (white glyph) | `expo-splash-screen` plugin `dark.image` |
| `assets/favicon.png` | 48² | PNG | yes | `expo.web.favicon` |
| `assets/favicon.ico` | 16/32/48 | ICO | yes | web tab fallback |
| `assets/icon.icns` **(regenerate)** | 16…1024 | ICNS | — | Electron packager (macOS) |
| `assets/icon.ico` **(new)** | 16/24/32/48/64/128/256 | ICO | yes | Electron packager (Windows) + Squirrel |
| `assets/tray-icon.png` + `tray-icon@2x.png` **(new)** | 16² + 32² | PNG | yes | Electron tray (Windows/Linux) |
| `assets/tray-iconTemplate.png` + `tray-iconTemplate@2x.png` **(new)** | 16² + 32² | PNG | yes | Electron tray (macOS template) |

## 6. Ordered task list

### Phase 0 — tooling and dependencies
1. Add devDependencies `sharp` and `png-to-ico` (`npm install -D sharp png-to-ico`); add
   runtime dependency `expo-splash-screen` (`npx expo install expo-splash-screen`).
2. Create `assets/source/app-icon-background.svg` (full-bleed gradient with color
   placeholders), `assets/source/app-icon-glyph.svg` (transparent symbol) and
   `assets/source/app-icon-monochrome.svg` (white silhouette); symbol flat, no text,
   bounding box ≤ 660/1024.
3. Create `scripts/generate-icons.mjs`:
   - composite background variant + glyph → `icon.png` (light), `icon-dark.png` (navy),
     `icon-tinted.png` (grayscale), `favicon.png` (48); render background alone →
     `android-icon-background.png`;
   - render glyph → `android-icon-foreground.png` (white), `notification-icon.png`
     (96, white), `tray-icon.png` + `tray-icon@2x.png` (recolored `#0A84FF`, 16/32),
     `splash-icon.png` (recolored `#0A84FF`) and `splash-icon-dark.png` (white);
   - render monochrome → `android-icon-monochrome.png`, `tray-iconTemplate.png` +
     `tray-iconTemplate@2x.png` (16/32);
   - build `favicon.ico`, `icon.ico` via `png-to-ico`; build `icon.icns` via temp
     `.iconset` + `sips` + `iconutil` (fail loudly if `iconutil` missing);
   - enforce `icon.png`/`icon-dark.png`/`icon-tinted.png` have **no alpha**;
   - print a file/dimension/alpha summary; be deterministic/idempotent.
4. Add `"icons": "node scripts/generate-icons.mjs"` to `package.json` scripts.

### Phase 1 — generate assets
5. Run `npm run icons`; verify with
   `sips -g pixelWidth -g pixelHeight -g hasAlpha assets/*.png`.

### Phase 2 — platform wiring (config only; native dirs are regenerated)
6. `app.json`:
   - `expo.version` → `"1.1.0"`.
   - add `expo.ios.buildNumber: "2"`; `expo.android.versionCode: 2`.
   - keep top-level `icon: "./assets/icon.png"`; set
     `ios.icon = { light: "./assets/icon.png", dark: "./assets/icon-dark.png",
     tinted: "./assets/icon-tinted.png" }`.
   - **remove** the legacy top-level `splash` block; add the plugin entry
     `["expo-splash-screen", { "backgroundColor": "#ffffff", "image":
     "./assets/splash-icon.png", "imageWidth": 200, "resizeMode": "contain", "dark":
     { "backgroundColor": "#000000", "image": "./assets/splash-icon-dark.png" } }]`.
   - `android.adaptiveIcon` → `foregroundImage`/`backgroundImage`/`monochromeImage` paths
     above; keep `backgroundColor: "#0A84FF"`.
   - add plugin entry `["expo-notifications", { "icon": "./assets/notification-icon.png",
     "color": "#0A84FF" }]`.
7. `electron/forge.config.ts`:
   - `MakerSquirrel.iconUrl` and `setupIcon` → `assets/icon.ico`.
   - add `icon: path.resolve(__dirname, '..', 'assets', 'icon.png')` to `MakerDeb` and
     `MakerRpm` options. (`packagerConfig.icon = assets/icon` now resolves
     `icon.icns`/`icon.ico`/`icon.png`.)
8. `electron/main.ts`: use `assets/tray-iconTemplate.png` on macOS and
   `assets/tray-icon.png` on Windows/Linux in `createTray()`; optionally use
   `assets/icon.ico` on Windows for `BrowserWindow.icon`.

### Phase 3 — version, changelog, docs
9. `package.json` `version` → `"1.1.0"`.
10. `CHANGELOG.md`: add `## [Unreleased]` and `## [1.1.0] - 2026-12-02` with
    **Changed** (redesigned icon + splash), **Fixed** (distinct Android adaptive layers;
    added Windows `.ico`; proper tray icon), **Changed** (splash migrated to
    `expo-splash-screen`).
11. `docs/DEPLOYMENT.md`: add "Regenerating the app icon" — `npm run icons`, `assets/source/`
    master files, per-platform outputs, macOS Dock cache reset.

## 7. Validation

- `npm run icons` completes and prints the expected file/dimension/alpha table.
- `sips` check: `icon*.png` have **no** alpha; foreground/monochrome/splash/notification
  **have** alpha; all sizes match §5.
- `npm run typecheck` and `npm run lint` stay green.
- `npx expo config --type public` resolves the `expo-splash-screen` and `expo-notifications`
  plugin entries without error.
- `npm run prebuild` (or `prebuild:clean`) then confirm Expo generated
  `android/app/src/main/res/mipmap-anydpi-v26|v33/`, per-density layers, and
  `ios/.../AppIcon.appiconset` (incl. dark/tinted) from the assets, and that the splash
  plugin produced `SplashScreen.storyboard` (iOS) / splash styles + drawable (Android).
- Visual (vision pipeline for the reviewer): Android circle/squircle/rounded masks,
  themed monochrome on Android 13+, light/dark; iOS light/dark/tinted; web tab at 16 px;
  Electron window + tray (mac template tinting, Win/Linux tray); splash = transparent
  symbol on white/black, no text/black square.

## 8. Risks

- SVG renderer drift → pin `sharp`, commit generated rasters.
- Silent alpha on iOS icon → generator enforces no-alpha; verified with `sips`.
- Native dirs are gitignored → must run `npm run prebuild` after asset changes.
- macOS Dock stale icon → `lsregister -kill` + `killall Dock` (documented).
- Tray on Windows needs small transparent assets → dedicated 16/32 tray files.
- Removing the legacy top-level `splash` changes existing splash behavior → migration to the
  `expo-splash-screen` plugin is verified via prebuild output in §7.

## 9. Out of scope

- Store listing artwork, in-app UI icons/avatars/fonts.
- Push notification backend behavior (only the small-icon/accent config changes).
- PWA manifest icons beyond `web.favicon`.

## 10. Commit plan

1. `feat(assets): redesign app icon and generate platform icon set` — SVGs, generator,
   generated assets.
2. `feat: wire redesigned icon across ios/android/web/desktop` — `app.json`,
   `forge.config.ts`, `main.ts`, `expo-splash-screen`/`expo-notifications` plugin entries.
3. `chore(release): bump to 1.1.0 and document icon pipeline` — versions, changelog, docs.

**Rollback:** all changes are assets/config; `git revert` of the three commits restores the
previous icon. Never commit `TEMP.md`/`TEMP_*.md` or `node_modules`.
