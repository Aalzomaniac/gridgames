# GRID // Sudoku & 2048 (Single Offline Android APK + Web PWA)

Minimalist black-and-white puzzle suite built for phones with crisp architectural borders, dark/light theme inversion, haptic feedback, and subtle sound ticks.

## Included Games

### I. Sudoku (6 Modes + Daily)
- **Classic 9×9** (Easy / Medium / Hard / Expert)
- **Mini 6×6** & **Mini 4×4**
- **Killer Sudoku** (dashed sum cages with corner totals)
- **X-Sudoku / Diagonal** (main hatched diagonals 1–9)
- **Thermo Sudoku** (strictly increasing bulb-to-tip paths)
- **Daily Challenge** (date-seeded puzzle + streak tracking)

### II. 2048 (10 Modes)
- **Classic 4×4**, **3×3 Tight**, **5×5 Wide**, **6×6 Mega**
- **Powers of 3** (Threes-style: `1+2=3`, `3+3=6`, `6+6=12`…)
- **Fibonacci** (`1+1=2`, `1+2=3`, `2+3=5`, `3+5=8`…)
- **Reverse 2048** (halve from `2048` down to `2`)
- **Blocked** (fixed locked hatched walls)
- **Timed 2:00** & **Zen Endless**

## Build the Single APK on GitHub

Push this folder to a GitHub repository (`main` branch). GitHub Actions automatically runs:

1. **`.github/workflows/build-apk.yml`** — bundles both games into `android/` and compiles **`GRID-Puzzles.apk`**.
   - Open the **Actions** tab on GitHub → click the latest **Build Android APK** run → download **`GRID-Puzzles-APK`**.
   - Transfer or download directly to your Android phone and install!
   - Push a tag like `v1.0.0` to also attach `GRID-Puzzles.apk` to a GitHub Release automatically.
2. **`.github/workflows/deploy.yml`** — deploys the exact same app to **GitHub Pages** so you can also play in any mobile browser or install it as a PWA.

## Project Structure

- `index.html`, `css/style.css`, `js/*.js` — unified game suite (zero runtime dependencies)
- `android/` — lightweight native Android WebView wrapper using `WebViewAssetLoader` (100% offline, ES-module safe, hardware Back button & theme status bar sync)
- `manifest.webmanifest`, `sw.js`, `icons/` — PWA install & offline cache support
