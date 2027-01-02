# Drag Knife Calculator — Full Documentation

**Version:** 1.6.0
**Application:** Drag Knife Calculator  
**Platform:** Windows 10/11 (x64), Electron 45  
**Project root:** `C:\dev\projects\drag-knife-calculator`

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Key Features](#2-key-features)
3. [Requirements](#3-requirements)
4. [Installation and Running](#4-installation-and-running)
5. [Building the Windows Installer](#5-building-the-windows-installer)
6. [Quick Start](#6-quick-start)
7. [Interface Overview](#7-interface-overview)
8. [Settings Reference](#8-settings-reference)
9. [Knife Profiles and Calibration](#9-knife-profiles-and-calibration)
10. [Toolpath and G-code Conventions](#10-toolpath-and-g-code-conventions)
11. [2D Toolpath View](#11-2d-toolpath-view)
12. [3D Cut Simulator](#12-3d-cut-simulator)
13. [SVG Import](#13-svg-import)
14. [Exporting Files](#14-exporting-files)
15. [Keyboard Shortcuts](#15-keyboard-shortcuts)
16. [Troubleshooting and FAQ](#16-troubleshooting-and-faq)
17. [Project Structure](#17-project-structure)
18. [Architecture and Developer Notes](#18-architecture-and-developer-notes)
19. [Version History](#19-version-history)
20. [License and Third-party Components](#20-license-and-third-party-components)

---

## 1. Introduction

Drag Knife Calculator is a standalone Windows desktop application that converts
SVG vector artwork into Mach3-compatible drag-knife G-code. It is designed for
CNC routers or plotters fitted with a free-swivelling tangential drag knife: a
blade holder that trails behind the machine's X/Y pivot axis and aligns itself
with the direction of travel while it is pressed into the material.

Because the blade tip trails behind the pivot by the **knife offset**, the
machine must move the pivot along a path that is offset ahead of the desired
cut line. The application calculates that compensated toolpath, inserts corner
swivel arcs, and generates the G-code.

The application also provides:

- A 2D toolpath preview with the artwork, compensated knife path and corner
  swivel arcs.
- A 3D cut simulator that shows the physical knife, the programmed pivot path
  and the final blade-tip cut trail together on the material sheet.
- Knife profiles, built-in presets and a corner-radius calibration workflow.
- G-code copy/save and toolpath SVG export.

The application is self-contained: the UI, converter, libraries and assets live
together in the project root. It does not require an internet connection.

---

## 2. Key Features

### Conversion and G-code

- Import SVG artwork from a file dialog, drag and drop, command line or file
  association.
- Support for physical SVG units (`mm`, `cm`, `in`, `pt`, `pc`) and `px`, with
  viewBox and `preserveAspectRatio` handling.
- Trailing-blade compensation using the configured knife offset.
- Automatic path sorting and start-point selection to shorten rapid travel.
- Cut order control: one **Optimize Order** button opens an options dialog
  (travel distance, inner contours first, keep SVG groups together, material
  border last, minimize swivel arcs, optimize cut start positions and optimize
  cut direction) plus manual move earlier/later reordering.
- Useful entry points chosen per path (segment anchors/corners, open-path
  endpoints, and open-path reversal) nearest the previous cut position.
- Optional numbered cut-order labels at each path's entry point in the 2D
  preview.
- Overcut / lead-in and lead-out with **None**, **On line** (closed paths
  only, following the path geometry) and **Extend** (straight movement
  direction) types plus configurable lengths, global default strategies and
  per-path overrides (selectable from preview order numbers, the Cut Order
  list or the Path Details card).
- Per-path cutting-direction override (**Auto**, **Normal**, **Reversed**) in
  the Path Details card, persisted in exported SVG project metadata.
- Filled SVG objects are shaded translucently with their SVG colours.
- Corner rotation detection based on a configurable angle threshold.
- G2/G3 corner swivel arcs centred on the contour corners.
- Absolute G-code in millimetres with incremental I/J arc centres
  (`G90`, `G91.1`, `G21`, `G17`).
- Proper XY feed-rate restoration after Z moves.
- Settings for XY/Z feed rates, move/rotation/cut depth, knife dimensions,
  material thickness, sampling precision, curve quality, corner threshold and
  configurable 2D/3D toolpath line widths.
- Mirror X, cut material border, show artwork overlay, show SVG fills and show
  order numbers options.
- G-code preview in the lower output panel with copy and save actions and a
  draggable divider to resize the output area (arrow keys, `Home`/`End` and
  double-click reset are supported; the height is remembered).
- Clean SVG export of the compensated knife path in millimetres.
- Contextual `i` info tooltips on controls throughout the interface.
- Open, export and save dialogs remember the last used directory between
  launches (`dialog-state.json` in the application user-data folder).

### Knife profiles and calibration

- Built-in knife presets:

  | Profile | Knife Offset | Blade Width | Blade Length | Rotation Depth |
  | --- | ---: | ---: | ---: | ---: |
  | Fine Detail | 0.25 mm | 0.40 mm | 18 mm | 0.30 mm |
  | Standard | 0.35 mm | 0.60 mm | 24 mm | 0.40 mm |
  | Deep Cut | 0.50 mm | 0.80 mm | 30 mm | 0.42 mm |
  | Heavy Duty | 0.80 mm | 1.10 mm | 36 mm | 0.45 mm |

- Custom profiles with persistent storage.
- Save modified presets as a new custom profile; revert a built-in preset to its
  defaults; delete custom profiles.
- Built-in 120 mm calibration pattern (sheet border, rounded-corner square,
  circle, diamond and star).
- Corner-radius calibration helper that estimates the knife offset from the
  measured corner radius of a test cut.

### 2D toolpath view

- Paper.js canvas with adaptive pan/zoom and fit-to-window.
- Artwork overlay and compensated knife path.
- Highlighted rotation arcs at corners.
- Optional cut-order numbers and entry-direction arrows at each path's entry
  point, toggled with **Order #** in the preview toolbar or **Show Order
  Numbers** in the Toolpath & Quality card.
- Interactive zoom buttons and mouse-wheel zoom.
- Configurable 2D line width; highlighted rotation arcs and lead overlays scale
  with it.
- Startup empty state with a drop zone and **Open SVG** button; drag and drop
  works anywhere in the window.

### Overcut / lead-in, lead-out and SVG fills

Lead-ins approach the start of a path; lead-outs extend past the end of a path
(for a closed contour, both meet at the entry/closure point). The **Overcut &
Leads** card controls the default strategies and lengths; each path can
override both.

Lead-in types:

- **None** — start directly at the path start (default for all open and closed
  paths, including closed paths whose start/end point is on a curve).
- **On line** — applicable to **closed paths only**: approach along the path
  line by following the ending portion of the path geometry into the start
  point for the configured distance. Curves, edges and corners are followed
  exactly.
- **Extend** — applicable to open and closed paths: start before the path start
  and move straight along the start movement direction into the path start.

Lead-out types:

- **None** — stop at the path end (default for all open and closed paths).
- **On line** — applicable to **closed paths only**: continue moving along the
  path-line as if the path had no end, by re-tracing the beginning of the path
  geometry for the configured distance. This follows curves, edges and corners
  exactly.
- **Extend** — applicable to open and closed paths: continue straight in the
  same direction as the current movement at the end of the path (the end
  tangent), for the configured distance.

The default is **None** for all paths and can be changed globally or for a
single path/end point. Open paths support **None** / **Extend**; **On line** is
disabled for open paths in the UI and falls back to None if set globally.

Per-path editing:

- Click an **order number** in the 2D preview or a **path row** in the Cut
  Order list. The selected path is highlighted, and the **Path Details** card
  below Cut Order shows its cutting direction plus lead-in/lead-out type and
  length overrides (leave a field empty to use the default). The panel also
  shows the effective lead-ins and lead-outs.
- **Cutting direction** offers **Auto** (let the optimizer/automatic entry
  selection choose), **Normal** (keep the original SVG winding/direction) and
  **Reversed** (cut the opposite way; for open paths this selects the starting
  endpoint). Direction overrides are stored in exported project metadata.
- Lead-ins and lead-outs are integrated into the drag-knife swivel/tangent
  handling, shown as violet (lead-in) and teal (lead-out) overlays in both the
  2D and 3D previews, included in G-code and SVG export, and followed by the 3D
  simulator. Entry points remain on the contour and can be optimized with the
  **Optimize Order** dialog (including the **Optimize cut start positions** and
  **Optimize cut direction** options).

**Show SVG Fills** draws filled SVG objects in the 2D preview using their SVG
fill colour at reduced opacity so the artwork stays visible through the
shading. Compound holes are rendered correctly.

### Cut order

- The **Cut Order** card lists every cut path in execution order with its
  number, name, length and move earlier/later buttons.
- The **Optimize Order** button opens a dialog with these options:
  - **Minimize travel distance**: reorder paths and choose entry points to
    shorten rapid moves between the end of one path and the start of the next.
  - **Cut inner contours first**: cut nested contours from the innermost to the
    outermost before their containing contours.
  - **Keep SVG groups together**: keep paths from the same SVG group adjacent
    in the cut order.
  - **Cut material border last**: place the material border after all artwork
    paths when Cut Border is enabled.
  - **Minimize swivel arcs**: closed-path entry anchors plus continuous samples
    along edges and curves are scored using both rapid travel and the blade
    rotation cost between the previous path end direction and the candidate
    start direction. The calculation uses the **effective lead-in start
    point/tangent and effective lead-out end point/tangent**, so extend and
    on-line lead-ins/lead-outs are taken into account. This prefers a different
    corner/edge or mid-curve entry whose tangent aligns with the preceding cut,
    reducing large between-path swivel arcs.
  - **Optimize cut start positions**: allow closed contours to start at any
    segment anchor/corner or curve anchor instead of their original first
    point.
  - **Optimize cut direction**: allow open paths to be cut from either endpoint
    unless a path direction override is set.
- **Apply** runs the optimizer with the selected options and stores them with
  the local settings and exported SVG project metadata. **Cancel**, the close
  button, clicking the backdrop or **Escape** closes the dialog without
  changing the current order or options. The dialog layout is keyboard
  accessible (focus stays inside the dialog while open).
- **Manual entry sliding**: for a selected closed path, use the **Entry
  position** slider in the Path Details panel or drag the numbered order
  handle along the path in the 2D preview. This fixes the entry at the chosen
  arc length; **Auto** clears the override and returns to automatic entry
  selection. Manual entry offsets are stored in exported SVG project metadata.
- **Direction arrows on handles**: each order-number handle shows two small
  arrows — violet for the effective entry/start direction (**in**) and teal
  for the effective exit/end direction (**out**). These show the actual
  start/end tangents after lead-in/lead-out processing, which can differ from
  each other.
- Without optimization, the converter automatically selects a useful entry
  point for each path: closed contours start at the segment anchor/corner
  nearest the previous cut end, and open paths can start at either endpoint
  (reversing the path when that is shorter). The rapid travel distance for the
  current order is shown under the list.
- Running **Optimize Order**, changing a setting or manually moving a path
  updates the G-code, the 2D preview and the 3D simulator.

### 3D cut simulator

- Three.js scene rendered on the material sheet.
- Trailing-blade knife model driven by the configured knife offset, blade
  width and blade length.
- Shows the **programmed pivot path** and the **actual blade-tip cut trail**
  at the same time.
- Distinct, thin colour-coded overlays for pivot cuts, swivel arcs, rapids, Z
  moves, the blade-tip trail and the reference artwork.
- Physical free-swivelling blade model: the blade only rotates while its tip is
  inside the material; heading stays frozen in the air.
- Numerical contour-following solver that keeps the blade tip on the correct
  cut path for straight cuts, curves, sharp corners and large knife offsets.
- Advanced corner swivel arcs keep the blade tip pinned on the corner while the
  pivot orbits it.
- Optional Follow Knife camera, slow-motion swivel playback, timeline scrub
  (mouse wheel scrubbing with `Shift` for fine steps), play/pause, restart and
  0.25×-10× playback speeds.
- HUD showing state, pivot X/Y/Z, blade tip X/Y/Z and blade heading.
- Configurable 3D line width (0 = automatic width scaled to the material).
- Warning banner when rotation depth or cut depth is at/above the material top,
  and frozen heading for swivel arcs simulated in the air.

---

## 3. Requirements

### To run the installed application

- Windows 10 or 11 (x64).
- No Node.js or other runtime is required when using the installed build.

### To run from source

- Windows 10/11 x64.
- Node.js 22.12 or newer (Node.js 24 is recommended).
- npm.
- Internet access only for the initial `npm install`.

### To rebuild the installer

- The same Node.js/npm environment.
- Electron and electron-builder are installed by `npm install`.
- Optional: `pandoc` on `PATH` for regenerating `docs/DOCUMENTATION.pdf` during
  release preparation.

---

## 4. Installation and Running

### From the Windows installer

Run the generated installer, for example:

```text
dist\Drag-Knife-Calculator-Setup-1.6.0.exe
```

The NSIS installer is per-user, allows choosing the installation directory and
creates desktop and Start Menu shortcuts.

### From source

```powershell
cd C:\dev\projects\drag-knife-calculator
npm install
npm start
```

Dependencies (`node_modules`) and build output (`dist`) are generated and are
not stored in the repository. After deleting them, run `npm install` again.

### Opening a file directly

```powershell
npm start -- "C:\path\to\drawing.svg"
```

The installed application also supports drag and drop and command line file
association.

---

## 5. Building the Windows Installer and Release Preparation

```powershell
cd C:\dev\projects\drag-knife-calculator
npm install
npm run dist:win
```

For full release preparation:

```powershell
npm run release
```

`npm run release` performs:

1. Syntax checks for all main/preload/renderer scripts.
2. Generates `docs/sbom.cdx.json` from `package-lock.json` and the vendored
   runtime libraries.
3. Generates `docs/LICENSE_INFORMATION.md` from `package-lock.json`.
4. Regenerates `docs/DOCUMENTATION.pdf` from `docs/DOCUMENTATION.md` when
   `pandoc` is available (otherwise it warns and skips).
5. Builds the Windows installer and verifies the expected artifacts.

Use `npm run release -- --skip-build` for metadata/documentation only or
`--skip-docs` to skip PDF generation. Individual steps are available as
`npm run generate:sbom`, `npm run generate:license`, `npm run docs:pdf` and
`npm run check`. `npm run capture:docs-screenshot` regenerates all documentation
screenshots from the running renderer; the GitHub release workflow runs it
automatically before preparing release assets.

Output:

```text
dist\Drag-Knife-Calculator-Setup-<version>.exe
dist\Drag-Knife-Calculator-Setup-<version>.exe.blockmap
dist\latest.yml
dist\win-unpacked\Drag Knife Calculator.exe
```

At version 1.6.0 the installer is:

```text
dist\Drag-Knife-Calculator-Setup-1.6.0.exe
```

The packaging configuration is in `package.json` (`build` section). The build
uses `src\assets\icons\icon.ico` and packages `src/**/*`, `LICENSE` and
`package.json`.

---

## 6. Quick Start

1. Launch **Drag Knife Calculator**.
2. Open an SVG using **Open SVG**, drag and drop, or `Ctrl+O`.
3. Select a knife profile such as **Standard**, or enter your own knife
   dimensions under **Knife & Machine**.
4. Set **Cut Depth**, **Move Depth**, **Rotation Depth**, material thickness and
   feed rates for your machine.
5. Check the 2D toolpath preview.
6. Switch to the **3D Cut Simulator** tab with `Ctrl+2` and press **Play**.
   Use **Follow Knife** to inspect corners and the blade-tip path.
7. Save or copy the G-code from the output panel.

![Startup empty state](screenshots/startup-empty-state.png)

Before opening a drawing, the preview shows the empty-state prompt and **Open
SVG** button. You can also click the **Source File** drop zone or drop an SVG
file anywhere in the window.

A bundled sample is available at `samples\rectangle.svg`.

---

## 7. Interface Overview

### Title bar and top actions

- **Open SVG** - load an SVG file into the converter.
- **Export SVG** - save the compensated toolpath as a clean SVG in millimetres, with embedded project metadata for round-trip loading.
- **Save G-code** - save the generated G-code (`.tap`, `.nc`, `.gcode`, `.txt`).
- **Copy** - copy the generated G-code to the clipboard.
- **Save** - appears after exporting an SVG or loading an exported/restored
  project; overwrites the current metadata-enabled SVG without another
  location prompt.
- Open, export and save dialogs remember the last used directory across
  launches (`dialog-state.json` in the application user-data folder).
- A version badge appears beside the subtitle, for example `v1.6.0`.

### Contextual help

Most controls have a small `i` button next to their label. Hover or focus the
button to read a tooltip explaining the setting; clicking an `i` icon inside a
toggle label does not toggle the control.

### Left sidebar

#### Source file

Shows the current file name, material size and units. The dashed drop area
accepts SVG files.

#### Knife Profile

- Profile selector with built-in and custom profiles.
- Summary line showing knife offset, blade width × blade length and rotation
  depth.
- **Save** — save the current values as a custom profile. When a built-in
  profile is modified, a new custom profile is created and the built-in preset
  stays unchanged.
- **Revert** — restore the selected profile's stored values.
- **Delete** — delete a selected custom profile.
- **Load Calibration Pattern** — load the built-in 120 mm calibration sheet.
- **Corner-radius calibration** — enter a measured corner radius to estimate
  the knife offset.

#### Knife & Machine

Contains all machine and knife settings. See [Settings Reference](#8-settings-reference).

#### Toolpath & Quality

- **Precision**, **Curve Quality** and **Angle Threshold** control toolpath
  sampling and corner detection.
- **2D Line Width** sets the stroke width of toolpath lines, rotation arcs and
  lead overlays in the 2D preview.
- **3D Line Width** sets the width of toolpath ribbons in the 3D simulator
  (`0` = automatic width scaled to the material size).
- **Mirror X**, **Cut Border**, **Show Artwork**, **Show SVG Fills** and **Show
  Order Numbers** toggle preview/geometry options.
- **Reset Settings** restores converter settings to their defaults.

#### Overcut & Leads

- **Default lead-in** and **Default lead-out** selectors: None, On line, Extend.
- **Lead-in length** and **Lead-out length** in millimetres for the defaults.

#### Path Details

- Shown below Cut Order for the selected path (click an order number or path
  row): **Cutting direction** (`Auto`, `Normal`, `Reversed`), **Entry
  position** slider + **Auto** reset for closed paths, per-path lead-in/lead-out
  type overrides, per-path length overrides, and the effective lead-in/lead-out
  summary.
- `Auto` lets the optimizer/automatic entry selection choose the orientation;
  `Normal` keeps the original SVG winding/direction; `Reversed` cuts the
  opposite way. For open paths, `Normal`/`Reversed` select the starting
  endpoint.
- Clicking a 2D order handle scrolls the sidebar to this card.

#### Initial Alignment

- **Alignment Line** toggle enables or disables the initial horizontal (+X)
  alignment cut below the material.
- **Start X** sets the pivot start position in millimetres from the material's
  left edge (negative values move left of the edge).
- **Below material** sets how far below the bottom edge the alignment line is
  cut.
- **Line length** sets the horizontal travel length of the alignment cut.
- The line is shown in green in the 2D preview and is included in the G-code
  header, cut, 3D simulation and travel calculation.
- Disabling the alignment line skips the alignment cut and the initial +X
  swivel arc at the first path; the first path then starts directly from its own
  entry geometry, assuming the blade is already aligned there (or will swivel
  during the first cut).

#### Cut Order

- **Optimize Order** opens the optimizer options dialog. Enable or disable
  travel distance, inner contours first, keep SVG groups together, material
  border last, minimize swivel arcs, optimize cut start positions and optimize
  cut direction, then click **Apply** or **Cancel**.
- Clicking an order number in the 2D preview or a path row selects that path
  for direction/lead-in/lead-out editing in the Path Details card; dragging a
  closed path's order-number handle slides its entry point along the path.
  Lead-out tags show active lead-outs in the list.
- Scrollable path order list with **▲**/**▼** buttons to manually move paths
  earlier or later and a summary of rapid travel between paths. **Show Order
  Numbers** is in the Toolpath & Quality card.

#### Output

Shows:

- Number of converted paths.
- Number of G-code lines.
- Estimated toolpath length.
- Estimated cut time.
- G-code output text area with **Copy** and **Save .tap** actions. Drag the
  divider between the preview and the output area to resize it (arrow keys
  resize when focused, `Shift` uses larger steps, `Home`/`End` pick
  minimum/maximum, double-click resets to the default height). The chosen
  height is remembered between launches in the renderer UI preferences.

### View tabs

- **2D Toolpath** (`Ctrl+1`) — preview the artwork, toolpath and rotation arcs.
- **3D Cut Simulator** (`Ctrl+2`) — play back the physical cutting simulation.

---

## 8. Settings Reference

| Setting | Default | Description |
| --- | ---: | --- |
| Knife Offset | 0.35 mm | Distance from the pivot axis to the blade tip. The trailing tip follows the cut line when the pivot is offset by this amount. Used for the active 3D knife model length. |
| Blade Width | 0.60 mm | Blade width. Used by the 3D knife model for visual proportions. |
| Blade Length | 24 mm | Blade/handle length. Used by the 3D knife model and the pivot-centre guide line. |
| Rotation Depth | 0.40 mm | Z height used while the head swivels around a corner. Must remain below the material top so the tip stays engaged. |
| Feed Rate XY | 2540 mm/min | Cutting feed rate for XY moves. |
| Feed Rate Z | 762 mm/min | Feed rate for plunge and retract moves. |
| Move Depth | 10 mm | Safe Z height for rapid repositioning and retracts. |
| Cut Depth | 0 mm | Z height used while cutting. In the simulator convention `Z = 0` is the bottom reference of the material. |
| Material Thickness | 0.5 mm | Thickness of the sheet. In the simulator, the material top is at `Z = Material Thickness`. |
| Precision | 0.1 mm | Maximum sampling distance along SVG curves when generating toolpath points. Smaller values produce smoother curves and more G-code lines. |
| Curve Quality | 0.5° | Tangent-angle tolerance used when merging sampled curve points into line segments. |
| Angle Threshold | 0.5° | Minimum corner turn angle that triggers a G2/G3 swivel arc. Smaller angles are followed as normal line moves. |
| 2D Line Width | 0.55 mm | Stroke width of toolpath lines and highlighted rotation arcs in the 2D preview. Lead overlays scale proportionally. |
| 3D Line Width | 0 (auto) mm | Width of toolpath ribbons in the 3D simulator. Set to 0 for automatic width that scales with the material size. |
| Mirror X | Off | Mirror the artwork horizontally before converting. |
| Cut Border | On | Add a rectangular border following the material sheet bounds. |
| Show Artwork | On | Overlay the original artwork in the 2D preview. |
| Show Order Numbers | On | Show cut-order numbers and entry-direction arrows in the 2D preview. |
| Minimize Travel Distance | On | Optimizer option: reorder paths and entry points to shorten rapid moves between paths. |
| Cut Inner Contours First | Off | Optimizer option: cut nested inner contours before the outer contours that contain them. |
| Keep SVG Groups Together | Off | Optimizer option: keep paths from the same SVG group adjacent in the cut order. |
| Cut Material Border Last | On | Optimizer option: place the material border after all artwork paths when Cut Border is enabled. |
| Minimize Swivel Arcs | Off | Optimizer option: prefer entry points and order transitions that align the blade direction with the previous path (including configured lead-in/lead-out start and end tangents), trading some rapid distance for smaller swivel arcs. |
| Optimize Cut Start Positions | On | Optimizer option: allow closed contours to start at any segment/corner or curve anchor instead of their original first point. |
| Optimize Cut Direction | On | Optimizer option: allow open paths to be cut from either endpoint unless overridden by per-path direction. |
| Show SVG Fills | On | Shade filled SVG objects in the 2D preview with their SVG fill colour at reduced opacity. |
| Overcut Mode | None | Default lead-out type for paths: None, On line (closed paths only, follows path geometry) or Extend (straight end direction). Per-path overrides are set from the Path Details card. |
| Overcut Distance | 0.5 mm | Default lead-out length in millimetres. Per-path overrides can use a different length. |
| Lead-in Mode | None | Default lead-in type for paths: None, On line (closed paths only, follows ending path geometry into the start) or Extend (straight start direction). Per-path overrides are set from the Path Details card. |
| Lead-in Distance | 0.5 mm | Default lead-in length in millimetres. Per-path overrides can use a different length. |
| Initial Alignment | On | Enable the horizontal (+X) alignment cut below the material before the first path. |
| Alignment Start X | 0 mm | Pivot start X coordinate of the alignment line relative to the material's left edge. |
| Alignment Below Material | 1.35 mm | Distance of the alignment line below the bottom edge of the material. |
| Alignment Length | 1.4 mm | Length of the initial alignment cut. If 0 or disabled, no alignment cut is emitted. |

Some fields accept negative or larger values where useful for machine offsets,
but the safe defaults should be used first.

### Depth convention

The application uses the following Z convention:

- `Z = Move Depth` (default 10 mm) — lifted, safe for rapids.
- `Z = Material Thickness` (default 0.5 mm) — top surface of the material.
- `Z = Rotation Depth` (default 0.4 mm) — slightly embedded, used for corner
  swivel arcs.
- `Z = Cut Depth` (default 0 mm) — cutting depth; for a 0.5 mm sheet this is a
  through-cut to the bottom.

**Rotation Depth must be smaller than Material Thickness.** If it is equal to or
greater than the material top, the blade is in the air and cannot be pushed
sideways to swivel. The simulator displays an orange warning banner and keeps
the blade heading frozen during such air arcs.

---

## 9. Knife Profiles and Calibration

### Profiles

Open the **Knife Profile** card to select, modify and save profiles.

- Built-in presets are read-only defaults. Editing values creates an unsaved
  modified state (shown as `modified` in the profile summary).
- **Save** creates a custom profile containing the current knife settings and
  selects it.
- **Revert** restores the currently selected profile's saved values.
- **Delete** removes the selected custom profile. Built-in presets cannot be
  deleted.
- Profiles are stored in the browser renderer's local storage
  (`localStorage`) and persist between launches.

### Corner-radius calibration

1. Click **Load Calibration Pattern** or choose **View → Load Calibration
   Pattern**.
2. Cut the 120 mm pattern using your normal feeds and depths.
3. Measure the radius left at a sharp outside or inside corner of the 60 mm
   square.
4. Open **Corner-radius calibration**, enter the measured radius in millimetres
   and click **Apply**. The measured radius is used to set **Knife Offset**.
5. Save the calibrated settings as a custom profile.

The calibration sheet also contains a circle, diamond and star so you can check
scale, tracking, over/under-cut and corner swivel behaviour.

![Calibration pattern and corner-radius calibration](screenshots/2d-calibration.png)

The **Knife Profile** card manages built-in and custom profiles, loads the
120 mm calibration pattern and expands **Corner-radius calibration** to enter a
measured corner radius.

### Tips for choosing a rotation depth

- Rotation depth should be deep enough to keep the tip engaged while swivelling
  but can be shallower than the main cut.
- For the default 0.5 mm material, values around 0.30–0.45 mm are typical.
- Always stay below the material thickness in the simulator.

---

## 10. Toolpath and G-code Conventions

### Pivot path versus blade tip

A drag knife has a fixed physical offset between the pivot (knife holder axis)
and the blade tip. The G-code XY coordinates are the **programmed pivot
positions**, offset ahead of the contour by the knife offset along the travel
direction. The actual blade tip trails behind the pivot by the same distance:

```text
blade tip = pivot − knife_offset × direction(heading)
```

The 3D simulator draws both:

- **Pivot path** — the programmed XY positions in the G-code.
- **Final cut path** — the actual blade-tip trajectory.

### Corner swivel arcs

At a corner where the turn angle is at least **Angle Threshold**, the converter
inserts a G2/G3 arc centred on the contour corner. The pivot travels around the
corner at radius equal to the knife offset, while the blade rotates about the
corner and the blade tip stays pinned on the corner. The toolpath:

1. Raises to `Rotation Depth`.
2. Executes the G2/G3 swivel arc.
3. Lowers to `Cut Depth`.
4. Continues along the next contour segment.

If the turn is below the threshold, the path continues with an ordinary line
move.

### G-code dialect

The generated file is suitable for Mach3 in absolute millimetre mode:

- `G21` metric, `G17` XY plane.
- `G90` absolute coordinates, `G91.1` incremental I/J arc centres.
- `G94` feed per minute.
- `G40 G49 G80` cancels cutter compensation, tool length offset and canned cycle.
- Spindle disabled (`S0 M3`), coolant off (`M9`), program end (`M30`).
- Feed rates are emitted with `F` and restored on XY cutting moves after Z
  moves.
- Coordinates are output with three decimal places.

### Example G-code structure

A typical file begins with the toolpath header comments, an optional initial
alignment cut (a short move at cut depth along +X below the material, configured
by the **Initial Alignment** card, to pull the blade into a known heading), and
then each converted path with a safe retract, rapid, plunges and cuts. With the
alignment line enabled, the converter also inserts an initial swivel arc at the
first path to rotate from the known +X heading to the first cut direction; when
the line is disabled, that initial arc is omitted. A corner swivel sequence
looks like:

```gcode
G1 Z0.400 F762.0
G2 X117.772 Y86.485 I-0.350 J0.000 F2540.0
G1 Z0.000 F762.0
G1 X117.772 Y86.485 F2540.0
```

### 3D simulator coordinate mapping

- World X = G-code X.
- World Z = −G-code Y (so SVG Y points map into the 3D scene correctly).
- World Y = G-code Z − Material Thickness (world Y = 0 is the material top;
  the sheet extends downward to `Y = −Material Thickness`).
- Height at cut depth 0 with 0.5 mm material is therefore −0.5 mm.

The simulator shows the sheet slightly translucent and renders the blade and
cut trail so the tip remains understandable when cutting at full depth.

---

## 11. 2D Toolpath View

The 2D view is a Paper.js canvas preview.

![2D Toolpath view](screenshots/2d-toolpath.png)

The toolbar shows **Save** because this example is an exported project with
valid embedded metadata. Save writes updated cut output back to that SVG file;
the button is hidden for ordinary SVGs until they have been exported.

![Save button after exporting an SVG](screenshots/2d-toolpath-after-export.png)

This second capture starts with an ordinary SVG and shows the app after the
first export, when **Save** becomes available beside **Export SVG**, **Save
G-code** and **Copy**.

- **Pan**: drag with the left mouse button (or use the view controls).
- **Zoom**: mouse wheel, and the **-** / **+** buttons.
- **Fit**: **Fit** button or `Ctrl+0`.
- The artwork overlay can be toggled with **Show Artwork**.
- Filled SVG objects can be shaded translucently with their SVG fill colours
  using **Show SVG Fills**.
- Blue toolpath lines show the compensated pivot path.
- The green line below the material shows the configured initial alignment cut
  (when enabled).
- Orange arcs highlight the corner rotation/swivel arcs.
- Violet lead-in and teal lead-out lines show configured lead-in/lead-out cuts.
- Numbered handles mark each path entry point; violet/teal arrows show the
  effective entry and exit directions. Handles of closed paths can be dragged
  along the path to move the entry point.
- The current material boundary and grid are drawn for reference.

### Toolpath & Quality panel

![Toolpath and Quality card](screenshots/2d-toolpath-quality.png)

- **Precision** controls the maximum curve sampling step in millimetres.
- **Curve Quality** controls tangent-angle merging of curve samples.
- **Angle Threshold** sets the minimum corner turn angle that inserts a G2/G3
  swivel arc.
- **2D Line Width** controls toolpath stroke thickness in the 2D preview;
  highlighted rotation arcs and lead overlays scale proportionally.
- **3D Line Width** controls ribbon thickness in the 3D simulator (`0` selects
  automatic width).
- **Mirror X**, **Cut Border**, **Show Artwork**, **Show SVG Fills** and **Show
  Order Numbers** toggle preview and geometry options. **Show SVG Fills** and
  **Show Order Numbers** live in this card, while the toolbar **Order #**
  button remains a quick toggle for order numbers.
- **Reset Settings** restores converter settings to defaults.

### Overcut & Leads panel

![Overcut and lead controls](screenshots/2d-overcut.png)

- **Default lead-in** and **Default lead-out** select **None**, **On line**
  (closed paths only) or **Extend**, with lengths in millimetres.
- The preview shows violet lead-in and teal lead-out overlays, and filled SVG
  objects are shaded translucently using their SVG fill colours and opacity.
- Per-path overrides are edited in the **Path Details** card.

### Path Details panel

![Path Details card](screenshots/2d-path-details.png)

- Clicking an order number in the preview or a path row in **Cut Order**
  selects a path and scrolls the sidebar to this card for 2D handle clicks.
- **Cutting direction** (`Auto`, `Normal`, `Reversed`) overrides the path
  winding or open-path start endpoint. The selected path is highlighted in the
  preview.
- Closed paths show an **Entry position** slider with **Auto** reset; the
  entry point can also be dragged directly along the contour using its numbered
  2D handle.
- Per-path lead-in/lead-out type and length overrides override the global
  defaults; the summary line shows the effective lead values. Per-path
  direction and lead overrides are stored in exported SVG project metadata.

### Cut Order panel

![Cut order panel](screenshots/2d-cut-order.png)

- The list shows each path in execution order with its number, label,
  lead-out tag when active, and move earlier/later buttons for manual
  reordering.
- The summary shows current rapid travel and reminds you to run **Optimize
  Order**.
- Order-number handles in the 2D preview use the same cut-order numbering;
  violet/teal arrows show effective start/exit directions.

### Optimize Cut Order dialog

![Optimize Cut Order dialog](screenshots/2d-optimize-order.png)

- **Minimize travel distance** shortens rapid moves between paths.
- **Cut inner contours first** orders nested contours from innermost to
  outermost before their containing contours.
- **Keep SVG groups together** keeps paths from the same nested SVG `<g>` group
  adjacent in the cut order (the outer SVG root wrapper is ignored).
- **Cut material border last** places the material border after artwork paths
  when **Cut Border** is enabled.
- **Minimize swivel arcs** adds blade rotation cost between the previous cut
  exit and candidate entry, including effective lead-in/lead-out geometry and
  continuous entry samples along edges/curves on closed paths.
- **Optimize cut start positions** allows closed contours to start at any
  segment/corner or curve anchor; when disabled the original first segment is
  kept.
- **Optimize cut direction** allows open paths to be cut from either endpoint
  unless a per-path direction override restricts them.
- **Apply** reorders paths and entry points and stores the options in local
  settings and exported SVG project metadata. **Cancel**, the close button,
  clicking the backdrop or `Escape` discards changes.

### Initial Alignment panel

![Initial Alignment card](screenshots/2d-initial-alignment.png)

- **Alignment Line** enables the horizontal (+X) alignment cut below the
  material; **Start X**, **Below material** and **Line length** configure it.
- The line is drawn green below the sheet and appears in the G-code header and
  3D simulator.
- Disabling it skips both the alignment cut and the initial +X swivel arc at
  the first path.

### G-code Output area

![Resized G-code Output area](screenshots/gcode-output-resize.png)

- **Copy** and **Save .tap** actions sit in the output toolbar.
- Drag the divider bar between the preview and output area to resize it; the
  divider is also keyboard accessible (arrow keys, `Shift` for larger steps,
  `Home`/`End`, double-click resets). The height is clamped to keep the preview
  usable and remembered between launches in the renderer UI preferences.

---

## 12. 3D Cut Simulator

Open the **3D Cut Simulator** tab (`Ctrl+2`).

![3D Cut Simulator overview](screenshots/3d-overview.png)

The overview shows the material sheet, configured pivot path, swivel arcs,
rapid moves, final blade-tip trail, HUD, colour legend and playback controls.

![Follow Knife swivel arc](screenshots/3d-follow-knife.png)

**Follow Knife** zooms in on the cutter while playback continues; corner
swivel arcs play back in slow motion so blade rotation around the corner is
easy to inspect.

![3D rotation-depth warning](screenshots/3d-depth-warning.png)

When **Rotation Depth** or **Cut Depth** is at or above **Material Thickness**,
an orange warning banner explains that the blade cannot swivel or cut in the
air; lifted swivel arcs are simulated with a frozen heading.

### Colour legend

| Colour | Meaning |
| --- | --- |
| Green | Final cut path (blade-tip trail) |
| Sky blue | Programmed pivot path while cutting |
| Violet | Lead-in pivot path overlay |
| Teal | Lead-out pivot path overlay |
| Orange swivel arcs | G2/G3 corner swivel arcs |
| Grey dashed | Lifted rapid moves |
| Grey-blue | Z moves |
| Light grey | Reference artwork |
| Amber arrow | Knife heading pointer |
| Orange ring and vertical line | Pivot centre position on the material plane |
| Yellow ring | Blade-tip XY projection on the material plane |

The toolpath ribbons use the configured **3D Line Width** when positive (or an
automatic thin width when set to `0`), so they remain visible when Follow
Knife zooms in. The vertical orange guide line drops from the cutter swivel
hub to the material plane; it is hidden behind the cutter nozzle so it does not
show through the tool body, but remains visible below it.

### Camera and playback controls

- **Orbit**: drag in the 3D view; rotates around the current camera target
  (initially the material centre, or the knife position while Follow Knife
  is active, or the point chosen by zoom-to-pointer).
- **Orbit around cutter**: press and drag with the middle mouse button (press
  the scroll wheel). The rotation pivot moves to the current cutter/nozzle
  pivot point on the material plane, keeping the current view unchanged at
  the moment of the press.
- **Pan**: right-drag or Shift-drag.
- **Zoom**: mouse wheel; zooms towards the point under the mouse pointer.
- **Follow Knife**: toggle button; zooms in and tracks the knife during
  playback. The button remains active until toggled off or Reset View is used.
- **Reset View**: resets the camera and stops following.
- **Play / Pause**: button or `Space` when the 3D view is active.
- **Restart**: jump back to the start.
- **Timeline**: drag or set the scrub slider; the mouse wheel scrubs the
  position (`Shift`+wheel uses finer steps), and the selected position is
  reflected in the time display and HUD.
- **Speed**: 0.25×, 0.5×, 1×, 2×, 5×, 10× (from the speed selector).
- HUD: state name, pivot X/Y/Z, blade tip X/Y/Z and blade heading.
- The timeline displays current time and total simulated duration.

Swivel arcs are intentionally played back slowly (factor 0.12) so the blade
rotation can be observed. This affects playback speed only, not the G-code or
the simulated time shown in the timeline.

### Physical blade model

The simulator models a free-swivelling tangential drag knife.

- **In material**: the blade tip is dragged and follows the cut contour. The
  orientation is solved so that the tip is one knife offset from the pivot.
- **In the air**: a free-swivelling blade has no material to push against, so
  its heading remains frozen during rapids, retracts and lifted arcs.
- **Corner swivel arcs**: during an engaged G2/G3 arc centred on a contour
  corner, the tip stays pinned on the corner while the pivot orbits it and the
  blade rotates radially.
- **Machine Z mapping**: the material top is at `Z = Material Thickness`, and
  the bottom reference is `Z = 0`. The rendered sheet has that physical
  thickness, with the world origin at the top surface.

### Contour-following solver

For every engaged cutting move, the simulator intersects the circle of radius
equal to the Knife Offset around the current pivot with the real artwork/border
contour.

1. A candidate point is accepted only when the blade heading (from tip to
   pivot) points forward along the contour tangent at that point.
2. The backward branch is rejected; this matters when a large knife offset
   (for example 7 mm) makes the offset pivot path loop around a tight curve.
3. One target contour polyline is chosen for each continuous cut run by scoring
   the complete run against the predicted trailing points. This prevents the
   solver from jumping to a nearby parallel path or to an overlapping sheet
   border.
4. Within a run, the selected contour is locked. Consecutive cut moves use the
   previous tip/heading as a continuity guide.

During a corner swivel arc the solver is bypassed and the tip is explicitly
pinned to the arc centre, because the G-code arc itself encodes the radial
rotation around the corner.

Non-cutting moves (Z moves, rapids and lifted arcs) inherit the last solved
cutting heading rather than the stale G-code travel direction. This keeps the
tip pinned during retracts and prevents a momentary jump at the corner.

### Warnings

The 3D view shows a warning banner when:

- **Rotation Depth** is at or above Material Thickness — the blade is lifted and
  cannot swivel at corners.
- **Cut Depth** is at or above Material Thickness — the blade never enters the
  material.

Air swivel arcs are counted and simulated with a frozen heading; no blade
rotation is shown in mid-air.

---

## 13. SVG Import

### Supported input

- SVG documents containing paths, compound paths, curves, lines, arcs and
  basic shapes imported by Paper.js.
- Nested SVG `<g>` groups are tracked so **Keep SVG groups together** can keep
  paths from the same group adjacent in the cut order.
- Filled objects retain their fill colour, opacity and fill rule for the
  translucent 2D fill preview; compound paths with holes are shaded correctly.
- Root dimensions in `mm`, `cm`, `in`, `pt`, `pc` and `px`.
- `viewBox` and `preserveAspectRatio` handling.

### Material bounds

The material size is determined from the SVG content:

- A full-sheet background rectangle (when the SVG has more than one path) is
  treated as the material boundary and is not cut unless **Cut Border** is
  enabled.
- Otherwise the bounds of the artwork become the material boundary.
- The normalized artwork is scaled/translated into the material coordinate
  system, with the SVG Y axis mapped to machine Y.

### Limitations and warnings

- Text and embedded raster images are not converted to toolpaths; the importer
  ignores them and emits a warning in the UI.
- The source SVG should contain vector paths or supported shapes.
- Very complex artwork can generate many G-code lines; increase **Precision**
  to reduce file size at the cost of curve smoothness.

---

## 14. Exporting Files

### G-code

Use **Save G-code**, **Save .tap** or `Ctrl+S`, or click **Copy** to place the
G-code on the clipboard. The save dialog accepts `.tap`, `.nc`, `.gcode` and
`.txt` files.

The file header includes:

- Creation date/time.
- Material size and thickness.
- Knife offset, blade dimensions.
- XY and Z feed rates.
- Move, rotation and cut depths.
- Precision, curve quality and angle threshold.

### Toolpath SVG and embedded project data

**Export SVG** (`Ctrl+Shift+S`) writes the compensated toolpath as a clean SVG
in millimetres, using the current material size and path geometry. This is
useful for inspecting or importing the toolpath into another application.

The exported SVG also contains a standard XML `<metadata id="dragknife-project">`
element with a JSON project payload:

- all current converter/machine/quality settings, including optimizer options,
  2D/3D line widths, lead-in/lead-out defaults and alignment settings,
- the current cut order and order label,
- per-path lead-in/lead-out type and length overrides,
- per-path cutting-direction overrides and manual entry-point offsets,
- the original source artwork text, so the file remains editable on reload,
- content hashes of the SVG payload and embedded source artwork.

When an exported SVG is opened again in the app, the metadata is validated:
if the SVG payload hash matches (ignoring formatting/comments and the metadata
element itself) and the embedded source hash matches, the stored settings, cut
order, overrides and original artwork are restored. The restored settings also
update the UI and are saved to the app settings store.

If the SVG geometry or embedded source was changed externally, the stored
project data is treated as stale and ignored, the current SVG is loaded as a
normal SVG using the current app settings, and a warning toast explains that
the stored settings were ignored. This prevents stale path order or lead-in
overrides from breaking a modified SVG. Other SVG applications can ignore the
metadata element without affecting the visible toolpath geometry.

The **Save** button appears after loading a valid metadata-enabled project or after
exporting an SVG. It writes the updated toolpath and project metadata to the
current SVG file without opening another location dialog. **Export SVG** remains
available when you want to choose a different location.

---

## 15. Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+O` | Open SVG |
| `Ctrl+S` | Save G-code |
| `Ctrl+Shift+S` | Export toolpath SVG |
| `Ctrl+1` | Switch to 2D Toolpath view |
| `Ctrl+2` | Switch to 3D Cut Simulator view |
| `Space` | Play/pause the 3D simulator when the 3D view is active |
| `Ctrl+0` | Fit drawing to window in the 2D view |
| `Ctrl+R` | Reset settings to defaults in the installed build; reload the window in development |
| `Ctrl+Alt+R` | Reset settings to defaults (development build only) |
| `Ctrl+Shift+I` | Toggle DevTools (development build only) |

Space is ignored while typing in an input field. In development, `Ctrl+R`
reloads the renderer (useful after script changes) and `Ctrl+Alt+R` resets
settings. The 3D timeline slider also accepts mouse-wheel scrubbing and
`Shift`+wheel for fine steps. The G-code Output divider accepts arrow keys
(`Shift` for larger steps), `Home`/`End` and double-click reset when focused.

---

## 16. Troubleshooting and FAQ

### The blade does not rotate at corners in the 3D simulator

Check **Rotation Depth** versus **Material Thickness**. Rotation Depth must be
less than the material thickness. If it is equal or greater, the blade is in
the air and cannot swivel; the 3D view shows a warning banner.

### The blade seems to rotate in mid-air

A free-swivelling drag knife cannot rotate in the air. The simulator freezes
its heading during rapids, retracts and lifted arcs. If you see a swivel arc
above the material, it is being treated as an air arc and displayed with a
frozen heading; the swivel count warning explains this.

### The cut trail appears wrong at a curved corner with a large knife offset

The contour solver uses the real contour tangent and locks one contour per
cut run, so tight curves and large offsets (tested up to 7 mm on the sample
rectangle) stay on the correct path. Check that the SVG is imported correctly
and the selected profile's Knife Offset matches your physical knife.

### The pivot path and blade-tip path are different

That is expected. The cyan/sky-blue line is the programmed pivot XY from the
G-code. The green line is the actual blade-tip trajectory, which trails behind
the pivot by the knife offset. The yellow ring marks the blade-tip XY on the
material plane; the orange ring and vertical orange drop line mark the pivot
centre.

### G-code feed rate seems different after a Z move

The converter restores the XY cutting feed rate after Z moves; the feed is
printed on the first XY move after the Z change. Check that both **Feed Rate
XY** and **Feed Rate Z** are set to your machine values.

### The estimated cut time is long

Estimated time is computed from toolpath length and feed rates, including Z
moves and swivel arcs. Large knife offsets create longer corner arcs due to the
orbit radius, increasing the path length and time.

### Where are settings and profiles stored?

Renderer settings are stored in the Electron application's browser local
storage under the `drag-knife-calculator.settings.v1` key, custom knife
profiles under `drag-knife-calculator.profiles.v1`, and the G-code Output
divider height under `drag-knife-calculator.ui.v1`. The last folder used by
Open/Export/Save dialogs is stored separately in `dialog-state.json` in the
application user-data directory. The Windows installer uses the standard
Electron user-data location. Built-in profiles are always restored from code.
Exported SVG project metadata stores its own copy of project settings and
per-path overrides for round-trip loading.

### How do I restore the default settings?

Click **Reset Settings** in the sidebar. In the installed build `Ctrl+R` also
resets settings; in development, use `Ctrl+Alt+R` (since `Ctrl+R` reloads the
window). Built-in profiles can also be reverted individually. The G-code Output
divider can be reset by double-clicking it.

### Rebuilding fails because files are in use

Close any running **Drag Knife Calculator** processes, especially
`dist\win-unpacked\Drag Knife Calculator.exe`, before running
`npm run dist:win`. Windows can lock the executable while it is running.

---

## 17. Project Structure

```text
C:\dev\projects\drag-knife-calculator\
├── .gitignore
├── LICENSE
├── README.md
├── package.json              Electron scripts and electron-builder configuration
├── package-lock.json
├── src/
│   ├── main/
│   │   ├── main.js           Electron main process
│   │   └── preload.js        Context-isolated preload bridge (window.api)
│   ├── renderer/
│   │   ├── index.html        Application markup and UI
│   │   ├── js/
│   │   │   ├── app.js        UI, profiles, file handling, settings persistence
│   │   │   ├── converter.js  Paper.js SVG import, path conversion, G-code
│   │   │   └── simulator-3d.js Three.js 3D simulator, solver, kinematic model
│   │   ├── styles/
│   │   │   └── main.css      Desktop dark theme
│   │   └── vendor/
│   │       ├── paper-full.js Paper.js library
│   │       ├── three.min.js  Three.js library
│   │       └── THREE-LICENSE.txt Three.js license
│   └── assets/
│       └── icons/
│           └── icon.ico      Application / executable / installer icon
├── samples/
│   ├── rectangle.svg         Basic sample artwork
│   ├── multiple-objects.svg  Nested multi-object sample
│   ├── overcut-fills.svg     Lead-in/out and SVG fill sample
│   └── exported-project.svg  Exported toolpath with embedded project metadata
├── scripts/
│   ├── lib/
│   │   ├── runtime-info.js   Shared package/vendor runtime metadata reader
│   │   └── print-pdf.js      Electron helper for documentation PDF printing
│   ├── capture-docs-screenshot.js Captures all docs screenshots from the app
│   ├── generate-sbom.js      CycloneDX SBOM generator
│   ├── generate-license-info.js License report generator
│   ├── generate-documentation.js Documentation PDF generator
│   └── release.js            Release preparation orchestrator
├── docs/
│   ├── DOCUMENTATION.md      This manual
│   ├── DOCUMENTATION.pdf     Printable version of this manual
│   ├── documentation.css     Styling used for DOCUMENTATION.pdf
│   ├── LICENSE_INFORMATION.md License summary
│   ├── sbom.cdx.json         CycloneDX SBOM
│   └── screenshots/          Documentation screenshots
├── AGENTS.md                 Build, release and development guide for AI agents
├── .editorconfig             Editor formatting defaults
├── node_modules/             Generated by npm install (not committed)
└── dist/                     Generated installer and unpacked app (not committed)
```

### File responsibilities

- **`src/main/main.js`** — creates the Electron BrowserWindow with `contextIsolation:
  true`, `nodeIntegration: false`, `sandbox: true` and strict web security;
  registers IPC handlers for open/save dialogs, clipboard, application info and
  menu actions with trusted-sender validation; blocks navigation, new windows,
  webviews and permission requests; sets up the application menu and file
  opening.
- **`src/main/preload.js`** — safely exposes `window.api` for renderer IPC calls.
- **`src/renderer/index.html`** — application layout: toolbar, sidebar, view tabs,
  2D/3D views, G-code output.
- **`src/renderer/styles/main.css`** — layout and visual theme, including 3D HUD and
  warning styles.
- **`src/renderer/js/app.js`** — wires UI controls to the converter, manages profiles
  and persistent settings, calibration pattern, drag/drop and IPC.
- **`src/renderer/js/converter.js`** — Paper.js SVG import and normalization, path
  sorting, drag-knife offsetting, corner arcs, G-code generation, reference
  polylines and SVG export.
- **`src/renderer/js/simulator-3d.js`** — G-code parser, duration model, contour
  solver, trailing-blade kinematics, Three.js scene and animation, playback
  controls, HUD and warnings.
- **`scripts/release.js`** — release preparation orchestrator (checks, SBOM,
  license report, documentation PDF and installer build).
- **`scripts/generate-sbom.js`** — generates `docs/sbom.cdx.json` from the lockfile
  and vendored runtime libraries.
- **`scripts/generate-license-info.js`** — generates `docs/LICENSE_INFORMATION.md`.
- **`scripts/generate-documentation.js`** - renders `docs/DOCUMENTATION.pdf` via
  pandoc and Electron when available.
- **`scripts/capture-docs-screenshot.js`** - opens the renderer in an offscreen
  Electron window and captures every screenshot used by this manual and the
  README (including the optimize dialog, Path Details, all sidebar panels, 3D
  simulator views and warning state).

---

## 18. Architecture and Developer Notes

### Process separation

The renderer is sandboxed and cannot access Node.js directly. `src/main/preload.js`
exposes a minimal API (`window.api`) for file dialogs, save operations,
clipboard and app info. The main process handles native dialogs and writes
files.

Security hardening:
- The renderer loads with a strict Content Security Policy (no `unsafe-eval`,
  no inline styles/scripts, no network connections).
- Dynamic order-label positioning uses an adopted `CSSStyleSheet` instead of
  inline style attributes to keep `style-src 'self'` intact.
- IPC handlers validate that calls come from the app's main frame and local
  `index.html` URL, and save payloads are type-checked and sanitized.
- Navigation away from the local page, new Electron windows, webviews and
  permission/device requests are denied.
- DevTools and reload menu items are available only in unpackaged development
  builds.
- Electron fuses disable `runAsNode`, Node CLI inspect options and
  `NODE_OPTIONS`, and enforce ASAR-only loading with embedded ASAR integrity
  validation in packaged builds.

### Converter pipeline

1. `normalizeSvgForImport` prepares the SVG.
2. Paper.js imports the document; raw paths are collected.
3. The material bounds are found and artwork is normalized/scaled.
4. SVG fill colours, opacity, fill rules, compound-path grouping and nested
   SVG group IDs (for the **Keep SVG groups together** optimizer option) are
   preserved during import and normalized together with the geometry.
5. Path metadata and entry-point candidates are built for each contour:
   closed paths offer segment anchors as candidate starts when start-position
   optimization is enabled, while open paths offer both endpoints and direction
   when direction optimization is enabled. The cut order is resolved from the
   manual order or the **Optimize Order** options; nested contours can be
   ordered inner-first using containment depth, explicit SVG groups can be kept
   together, and travel/swivel scoring selects the next path and entry point.
6. After entry points are chosen, lead-in and lead-out settings are resolved
   per path (global default plus per-path override). **Extend** prepends or
   appends a straight tail along the start/end tangent. **On line** (closed
   paths) extracts an open traversal from the closed path geometry by arc
   length: lead-in starts on the ending portion and continues into the loop;
   lead-out continues from the loop into a re-tracing of the path beginning.
   Curves are split at exact arc-length points and the normal trailing-blade
   swivel arcs are inserted where a lead-in or lead-out changes direction.
7. `createDragknifePath` samples each curve at `Precision`, offsets each point
   along the local tangent by `Knife Offset`, merges points within
   `Curve Quality`, and inserts G2/G3 arcs at corners above
   `Angle Threshold`.
8. `adjustDragKnifeAngle` adds swivel arcs between consecutive paths as needed.
9. `generateGcode` emits the Mach3 dialect with numbered lines and headers.
10. Reference polylines at 0.75 mm sampling expose the original artwork to the
    3D view; the final cut contours (including lead-in and lead-out tails) are
    also exposed so the simulator's contour solver follows the actual cut lines.
11. SVG export re-emits the compensated toolpath and embeds the current
    settings, cut order, per-path direction/lead overrides, manual entry offsets
    and original source artwork in `<metadata id="dragknife-project">`, with
    content hashes validated on reload.

### Simulator overview

`parseGcode` converts G-code lines into move records with types:

- `rapid` — G0.
- `z` — Z-only moves.
- `cut` — XY cutting moves at cut depth.
- `turn` — corner swivel arcs / non-cut moves above cut depth.
- `arcCut` — arc moves at cut depth.

Each move receives contact state based on whether the blade is below the
material top, heading data, duration and start/end times. `applyContourSolver`
then solves blade headings for cutting moves against the final cut-contour
polylines (contours with lead-in/lead-out tails, or artwork/border). Finally
the trail data is built from cutting moves and rendered as a green ribbon.

The Three.js scene uses:

- Material box with translucent top surface, boundary edges and grid.
- Ribbons for planned pivot cuts, swivel arcs, and the final trail.
- Dashed line segments for rapids and plain lines for Z moves.
- Reference artwork polyline overlay.
- Knife model group: tip cone, arm, swivel hub/handle, heading pointer.
- Pivot ring, thin blade-tip surface ring and depth-tested vertical pivot guide.

### Simulation time

Durations are estimated from path length and feed rates. Rapid feed is modelled
as `max(2.5 × XY feed, 5000 mm/min)`. Swivel arcs are slowed during playback
only by the `SWIVEL_SLOWDOWN` display factor.

### Testing checklist for changes

- `node --check` for every renderer script.
- Run `npm run capture:docs-screenshot` and confirm all documentation screenshots
  regenerate without errors.
- Load `samples\rectangle.svg` and confirm the 2D path and 3D view appear
  without console errors.
- Run `npm run check` and `npm run release -- --skip-build` to verify generated
  SBOM, license report and documentation metadata.
- Verify per-path cutting direction (`Auto`/`Normal`/`Reversed`), manual entry
  sliding, lead-in/lead-out overrides and the **Optimize Order** dialog options
  including SVG groups and material border last; confirm options persist in
  exported project metadata and local settings.
- Verify the G-code Output divider drag, keyboard resize, double-click reset and
  height persistence across reloads.
- Verify **Open SVG** / **Export SVG** dialogs remember the last folder.
- Test default **Standard** profile and a large custom offset such as 7 mm.
- Verify the blade tip follows the green contour around curves and corners,
  stays pinned during Z retracts and corner arcs, and does not jump to adjacent
  paths.
- Verify the warning appears when rotation depth is set to or above material
  thickness.
- Rebuild the installer with `npm run dist:win` and run a packaged smoke test.

---

## 19. Version History

This project builds on an earlier prototype and has evolved through focused
fixes to the drag-knife physics and 3D simulator.

- **1.0.0** — Initial Electron Drag Knife Calculator application, profile
  presets, converter, 2D preview, basic 3D simulator, calibration workflow and
  Windows installer.
- **1.1.0** — Physical Z datum correction (material top at `Z = Material
  Thickness`), blade heading frozen in air, warnings for invalid rotation/cut
  depth, version badge.
- **1.2.0** — Numerical contour-following solver for blade tip position;
  translucent sheet; surface tip marker; follow and swivel slow-motion
  verification.
- **1.2.1** — Solver path locking and predicted trailing position to avoid
  selecting nearby parallel contours.
- **1.2.2** — Run-level contour selection and targeted fixes for the bottom-left
  corner region on long paths.
- **1.2.3** — Tangent-validated candidate solver for large knife offsets (e.g.
  7 mm) with alignment-cut target correction.
- **1.2.4** — Orange pivot-centre drop line and pivot-centre guide; thin
  toolpath ribbons.
- **1.2.5** — Combined documentation and thinner line/ring styling.
- **1.2.6** — Pivot guide line depth-tested and hidden behind the cutter nozzle.
- **1.2.7** — Removed the small blade-tip ball marker.
- **1.2.8** — Thinned the orange pivot ring and yellow tip ring.
- **1.2.9** — Fixed stale heading on Z retracts/lifts after solved cuts so the
  tip stays pinned at corners; final 3D simulator polish.
- **1.3.0** — 3D mouse-wheel zoom now targets the point under the cursor;
  Ctrl+R resets settings without reloading; numeric field conversion is
  debounced; file I/O is asynchronous; removed debug-only APIs and dead marker
  code.
- **1.3.1** — Middle mouse button drag (scroll-wheel press) sets the 3D orbit
  pivot to the current cutter nozzle pivot point on the material plane.
- **1.4.0** — Cut-order control with numbered entry-point labels, inner-first
  and travel-optimized ordering, manual reordering, and an SVG multi-object
  sample; SVG fill metadata and translucent fill preview; overcut lead-in and
  lead-out controls (None / On line / Extend) with global defaults and
  per-path overrides; embedded project metadata with content-hash validation
  in exported SVG; swivel-aware entry-point selection including lead-in/out
  geometry; manual entry-point sliding via slider and draggable order handles;
  in/out direction arrows on handles; 3D lead-in/lead-out pivot-path overlays;
  fixed closed-path pivot-closure chord and 3D lead-in path visibility.
- **1.5.0** - Configurable initial cutter alignment line below the material
  (enable/disable, Start X, distance below material and length) with 2D preview
  overlay, G-code header/G-code output and 3D contour-solver support; disabled
  mode skips the initial +X swivel arc at the first path; repository layout
  reorganized under `src/`, `samples/`, `docs/` and `scripts/`; release
  preparation script with generated CycloneDX SBOM, license report and optional
  documentation PDF; single icon source at `src/assets/icons/icon.ico`.
- **1.5.1** - Security hardening and dependency update: Electron 45.8.3 and
  electron-builder 26.18.1 with transitive overrides (zero npm audit
  vulnerabilities); trusted-sender validation and payload sanitization for IPC;
  navigation, redirect, webview, window-open and permission blocking; strict
  Content Security Policy without `unsafe-eval` or inline styles (Paper.js
  patches and adopted stylesheet for order labels); Electron fuses for
  ASAR-only loading and embedded ASAR integrity validation; dev-only
  DevTools/reload menu; updated documentation and SBOM/license metadata.
- **1.5.2** - Added a metadata-aware **Save** action that overwrites the current
  exported or restored project SVG without another location prompt.
- **1.5.3** - Added captures of the running Windows application showing the
  metadata-aware **Save** action, including after the first SVG export.
- **1.6.0** - Reworked cut-order optimization into a single **Optimize Order**
  dialog with persistent options (minimize travel, inner contours first, keep
  SVG groups together, material border last, minimize swivel arcs, optimize cut
  start positions and cut direction); added per-path cutting direction
  (`Auto`/`Normal`/`Reversed`), separate **Path Details** card below Cut Order,
  **Show SVG Fills** and **Show Order Numbers** in Toolpath & Quality,
  contextual `i` help tooltips, configurable 2D/3D line widths, 3D timeline
  mouse-wheel scrubbing, remembered last dialog directory, and a draggable
  resizable G-code Output divider (keyboard accessible, height remembered).
  Refreshed documentation and captured screenshots covering every feature.

---

## 20. License and Third-party Components

- **Drag Knife Calculator** — MIT License. See `LICENSE`.
- **Paper.js** — bundled at `src/renderer/vendor/paper-full.js`, MIT License.
- **Three.js** — bundled at `src/renderer/vendor/three.min.js`, MIT License; see
  `src/renderer/vendor/THREE-LICENSE.txt`.
- **Electron** — MIT License; third-party notices are included in the packaged
  application by Electron.
- **electron-builder** — used for building the Windows NSIS installer.

---

*End of documentation.*
