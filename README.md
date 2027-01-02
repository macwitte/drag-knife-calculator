# Drag Knife Calculator

A complete Electron desktop application that converts SVG artwork into
Mach3-compatible **drag-knife G-code**.

See [DOCUMENTATION.md](docs/DOCUMENTATION.md) for the full user and developer manual
(the same content is available as [DOCUMENTATION.pdf](docs/DOCUMENTATION.pdf)).
License details are in [LICENSE_INFORMATION.md](docs/LICENSE_INFORMATION.md) and the
CycloneDX SBOM is [sbom.cdx.json](docs/sbom.cdx.json).

## Screenshots

### 2D Toolpath view

![2D Toolpath view](docs/screenshots/2d-toolpath.png)

The 2D view shows the artwork with translucent SVG fill colours, the compensated
knife path, lead-in/lead-out extensions (violet/teal), corner rotation arcs,
numbered entry-point handles with in/out direction arrows, machine settings and
generated G-code.

### Save after the first SVG export

![Save button after exporting an SVG](docs/screenshots/2d-toolpath-after-export.png)

This capture starts with an ordinary SVG, exports it once, and then shows the
new **Save** action beside **Export SVG**, **Save G-code** and **Copy**.

### Cut order, entry sliding and swivel reduction

![Cut order panel](docs/screenshots/2d-cut-order.png)

The **Cut Order** panel provides an **Optimize Order** dialog with options for
travel distance, inner-first ordering, SVG groups, border-last ordering,
swivel-arc reduction, cut start positions and cut directions, plus manual path
reordering, per-path lead-in/lead-out tags and a rapid-travel summary.

![Overcut and lead controls](docs/screenshots/2d-overcut.png)

Selecting an order number or path row opens the **Path Details** card for
sliding the closed-path entry point, choosing cut direction, overriding
lead-in/lead-out type and length, and seeing the effective lead settings. SVG
fills can be toggled and shaded with their source SVG colours.

### 3D Cut Simulator

![3D Cut Simulator overview](docs/screenshots/3d-overview.png)

The 3D simulation shows the material sheet, the programmed pivot path, lead-in
and lead-out pivot overlays, corner swivel arcs and the final blade-tip cut
trail together, colour-coded by movement type.

### Follow Knife

![Follow Knife swivel arc](docs/screenshots/3d-follow-knife.png)

**Follow Knife** zooms in on the cutter during playback. The blade only swivels
while its tip is in the material; corner arcs play in slow motion so the
rotation around the corner is easy to inspect. The orange ring and vertical
line show the pivot centre on the material plane, and the yellow ring marks
the blade-tip XY.

### Calibration pattern

![Calibration pattern in 2D view](docs/screenshots/2d-calibration.png)

The built-in 120 mm calibration pattern includes a sheet border, square,
circle, diamond and star to verify scale, cut depth, tracking and corner
swivel behaviour.

Features:

- Native Electron window, application menu and file dialogs
- Open SVG via dialog, drag & drop, or command line / file association
- Paper.js canvas preview with pan (drag), zoom (wheel / buttons) and fit
- Drag-knife toolpath generation with trailing-blade offset, path sorting,
  start-point selection, corner rotation arcs and G2/G3 arc output
- Cut order control for imported SVG paths
  - Numbered entry-point labels in the 2D preview (toggleable)
  - **Optimize Order** button opens an options dialog with **Apply** and
    **Cancel** actions; choices persist with local settings and exported SVG
    metadata
  - Optimization options: minimize travel distance, cut inner contours first,
    keep SVG groups together, cut the material border last, minimize swivel
    arcs, optimize cut start positions and optimize cut direction
  - Swivel-arc minimization chooses entry corners/edges (sampling continuously
    along edges and curves on closed paths) and cut order using both rapid
    travel and between-path blade rotation cost, including configured lead-in
    and lead-out start/end points and tangents
  - Manual path reordering with per-path move earlier/later controls
  - Manual entry-point sliding on closed paths: slide the **Entry position**
    slider in the Path Details card or drag the numbered handle along the
    path; **Auto** restores automatic entry selection
  - Order-number handles show two direction arrows: violet for the effective
    entry/start direction and teal for the exit/end direction (updated when
    lead-in/lead-out is active)
  - Entry points chosen automatically from useful contour anchors/endpoints
    (corners, curve joins, open-path endpoints and reversed open paths) based
    on the previous cut position; open paths can be reversed when useful
  - Rapid travel distance shown for the current cut order
- Configurable initial cutter alignment line
  - Optional horizontal (+X) alignment cut below the material to pull the
    trailing blade into a known heading before the first path
  - Enable/disable toggle plus Start X, distance below the material and line
    length in millimetres
  - Shown in green in the 2D preview and included in the G-code and 3D
    simulation
  - When disabled, the alignment cut and the initial +X swivel arc at the first
    path are skipped (start the first path with the blade manually aligned or
    let it swivel into the cut)
- Overcut / lead-in and lead-out support
  - Three lead-in types:
    - **None** — no lead-in (default for all paths)
    - **On line** (closed paths only) — enters along the path geometry by
      following the ending portion of the path into the start point
    - **Extend** (open and closed paths) — approaches straight along the start
      movement direction
  - Three lead-out types:
    - **None** — no lead-out (default for all paths)
    - **On line** (closed paths only) — continues along the path geometry by
      re-tracing the beginning of the path for the configured distance,
      including curves, edges and corners
    - **Extend** (open and closed paths) — continues straight in the current
      movement direction at the end of the path
  - Global default strategies and lengths for both lead-in and lead-out, plus
    per-path type and length overrides
  - Select an order number in the 2D preview or a path row in Cut Order to
    edit that path's lead-in and lead-out
  - Lead-ins and lead-outs are included in the 2D preview, G-code, SVG export
    and the 3D simulator (with violet lead-in and teal lead-out pivot-path
    overlays); entry points are still chosen from useful path anchors
  - Translucent preview shading for filled SVG objects using their SVG fill
    colour, with a **Show SVG Fills** toggle
- All converter settings:
  - Knife offset, XY and Z feed rates
  - Blade width and blade length (used by the 3D knife model)
  - Move, rotation and cut depth
  - Material thickness (G-code header comment)
  - Precision, curve quality, angle threshold
  - Mirror X, cut material border, show artwork overlay
- Knife profile manager with built-in presets and custom profiles
  - Fine Detail (0.25 mm), Standard (0.35 mm), Deep Cut (0.50 mm),
    Heavy Duty (0.80 mm)
  - Save, revert and delete custom profiles; profiles persist between launches
  - Modified built-in presets can be saved as a new custom profile or reverted
- Calibration workflow
  - Built-in 120 mm calibration pattern (sheet border, square, circle, diamond,
    star) to verify scale, over/under-cut and corner swivel
  - Corner-radius calibration: enter the measured corner radius from a test cut
    to set the knife offset; save the result as a custom profile
- 2D Toolpath / 3D Cut Simulator views
  - 2D view: adaptive pan/zoom canvas with artwork overlay, rotation arcs and
    optional cut-order numbers at each path's entry point
  - 3D view: Three.js simulation on the material sheet with a trailing-blade
    knife model driven by the configured knife parameters
  - Shows both paths at once with distinct colours: the programmed pivot path
    (cyan), corner swivel arcs (orange), lifted rapids (grey, dashed) and the
    final blade-tip cut trail (green, drawn on top of the pivot path)
  - Physically modelled free-swivelling tangential blade: machine Z is mapped
    with the material top at `Z = Material Thickness` and the bottom at `Z = 0`.
    The blade only turns while its tip is pressed into the material; in the air
    (rapids, retracts, or swivel arcs above the material) its heading stays
    frozen. Valid corner swivel arcs take place slightly inside the material at
    the configured Rotation Depth.
  - Blade orientation is solved instead of guessed: for every engaged move the
    simulator intersects the circle of radius *Knife Offset* around the pivot
    with the real artwork/border cut line. A candidate is valid only when the
    blade heading (tip to pivot) points forward along the contour tangent at
    the tip; this rejects the wrong branch even when a large knife offset
    (several mm) makes the offset pivot path loop at tight curves. One target
    contour is chosen for the whole cut run (an artwork path or the sheet
    border) by scoring the complete run, so the blade cannot jump to a nearby
    or overlapping path. The tip therefore stays on the correct cut line even
    at full Cut Depth, on curves, and where the artwork lies on the sheet
    border. During a corner swivel arc (pivot orbiting the corner) the tip
    stays pinned on the corner while the blade turns.
  - The material sheet is slightly translucent and a bright ring mirrors the
    blade-tip XY on the sheet surface, so the tip on the cut line stays visible
    when it is at the bottom of the cut.
  - A thin orange vertical drop line runs from the cutter/pivot centre down to
    the material plane and ends in the pivot ring, showing exactly where the
    programmed cutter XY is on the sheet.
  - Knife model with an amber heading arrow so its rotation/swivel is clearly
    visible; **Follow Knife** zooms in and tracks the knife during playback
  - Swivel arcs play in slow motion so the blade rotation can be seen at
    normal playback speed
  - A warning appears in the 3D view if Rotation Depth or Cut Depth is at or
    above the material top, because the blade cannot swivel or cut in the air
  - Play/pause, restart, timeline scrub and 0.25x-10x speed controls
  - Orbit (drag), orbit around the current cutter pivot (middle-drag / press
    the scroll wheel), pan (right-drag / Shift-drag), zoom towards the mouse
    pointer (wheel), Follow Knife and Reset View
  - HUD showing state, pivot X/Y/Z, blade tip X/Y/Z and blade heading
- G-code output with proper XY feed-rate restoration after Z moves and a
  **Height** slider in the G-code Output toolbar to resize the output area
- Unit-aware SVG import: `mm`, `cm`, `in`, `pt`, `pc` and `px` root sizes,
  viewBox and preserveAspectRatio handling; warning for ignored text or images
- Copy G-code, save G-code (`.tap`, `.nc`, `.gcode`, `.txt`)
- Export generated toolpath as clean SVG in millimetres
- Project metadata embedded in exported SVG
  - Stores current settings, cut order, per-path lead-in/lead-out overrides and
    the original source artwork in a `<metadata id="dragknife-project">` block
  - Reopening the exported SVG restores the project settings and editable artwork
  - Content hashes verify the SVG and embedded source are unchanged; if the SVG
    was modified externally, stored settings are ignored safely with a warning
- Settings persistence between launches
- Windows NSIS installer configuration (x64)

## Knife profiles and calibration

Open the **Knife Profile** card in the left sidebar to choose a preset, adjust
the numbers under **Knife & Machine**, then:

- **Save** stores changes to a custom profile (built-in presets are duplicated
  as a new custom profile, so the presets always stay available).
- **Revert** restores the selected profile's stored values.
- **Delete** removes the selected custom profile.

To calibrate the knife offset:

1. Click **Load Calibration Pattern** (or use **View > Load Calibration Pattern**).
2. Cut the pattern at your usual feeds and depths.
3. Measure the radius left at a sharp outside/inside corner of the 60 mm square.
4. Open **Corner-radius calibration**, enter the measured radius in millimetres
   and click **Apply**. This sets **Knife Offset** to the measured value.
5. Save the calibrated setup as a custom profile.

The G-code XY coordinates are the pivot (knife-holder) positions, offset ahead
of the contour by the knife offset along the travel direction. The actual blade
tip trails behind the pivot by the same distance. G2/G3 corner swivel arcs are
centred on the contour corner, and the 3D simulator reproduces this trailing
kinematics so you can check corners, swivel arcs and the final cut trail before
cutting. The simulator finds the blade angle by searching the contour for the
point exactly one knife offset from the pivot (the trailing solution), so the
tip follows the cut line through straight cuts, curves and corners. During a
corner swivel arc the tip stays on the corner while the pivot orbits it.

Before the first contour, the optional **Initial Alignment** line cuts a short
horizontal (+X) move below the material. It pulls the trailing blade into a
known heading so the first contour can swivel from that known orientation (the
line starts at **Start X** from the left edge and **Below material** below the
bottom edge; the blade tip trails the programmed pivot by the knife offset). The
default line is at `X = 0`, `1.35 mm` below the material, `1.4 mm` long. Disable
it if you prefer to align the blade manually; the first path then starts directly
without the initial +X swivel arc.

A tangential drag knife has no motor to rotate the blade: it is a free
trailing caster. It can only swivel while the tip is in contact with the
material, pushed sideways by the drag of the cut. In this app's coordinate
convention the top of the material is `Z = Material Thickness` and `Z = 0` is
the cut-depth reference (the bottom of a through-cut). **Rotation Depth** must
therefore stay below **Material Thickness** (the default 0.5 mm sheet uses
0.3-0.45 mm), so the blade remains slightly embedded while the head orbits a
corner. When the blade is lifted above the material for a rapid move, or when
Rotation Depth is at/above the material top, the simulator keeps the heading
frozen and shows a warning.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+O` | Open SVG |
| `Ctrl+S` | Save G-code |
| `Ctrl+Shift+S` | Export toolpath SVG |
| `Ctrl+1` | 2D Toolpath view |
| `Ctrl+2` | 3D Cut Simulator view |
| `Space` | Play/pause the 3D simulator (when the 3D view is active) |
| `Ctrl+0` | Fit drawing to window (2D view) |
| `Ctrl+R` | Reset settings to defaults |

In the 2D toolbar you can also zoom with the **−** / **+** buttons or the mouse
wheel, and pan by dragging.


## Run from source

```powershell
cd C:\dev\projects\drag-knife-calculator
npm install
npm start
```

You can also open an SVG directly:

```powershell
npm start -- "C:\path\to\drawing.svg"
```

## Build Windows installer and release

```powershell
npm run dist:win
```

For a complete release preparation (syntax checks, regenerated SBOM and license
information, documentation PDF when `pandoc` is available, and the Windows
installer):

```powershell
npm run release
```

See [AGENTS.md](AGENTS.md) for the full build, release and verification workflow.

Build output:

```text
dist\Drag-Knife-Calculator-Setup-1.5.3.exe
dist\win-unpacked\Drag Knife Calculator.exe
```

The installer is a standard per-user NSIS installer that lets the user choose
the installation directory and creates desktop and Start Menu shortcuts.

## Project layout

```text
src/
  main/
    main.js             Electron main process (window, menu, IPC, dialogs)
    preload.js          Safe bridge for renderer (context isolated)
  renderer/
    index.html          Application UI
    js/
      app.js            UI bindings, file handling, settings persistence
      converter.js      Paper.js drag-knife path + G-code engine
      simulator-3d.js   Three.js 3D cut simulator and trailing-blade kinematics
    styles/
      main.css          Dark desktop UI theme
    vendor/
      paper-full.js     Paper.js library
      three.min.js      Three.js library (MIT)
      THREE-LICENSE.txt Three.js license
  assets/
    icons/
      icon.ico          Application / executable / installer icon
samples/
  rectangle.svg         Basic sample artwork
  multiple-objects.svg  Multi-object sample with nested contours and an open path
  overcut-fills.svg     Filled SVG sample for lead-in/lead-out and fill preview
  exported-project.svg  Exported toolpath SVG with embedded project metadata
scripts/
  lib/
    runtime-info.js     Shared package/vendor runtime metadata reader
    print-pdf.js        Electron helper for documentation PDF printing
  generate-sbom.js      CycloneDX SBOM generator
  generate-license-info.js License report generator
  generate-documentation.js Documentation PDF generator
  release.js            Release preparation orchestrator
docs/
  DOCUMENTATION.md      Full user and developer manual
  DOCUMENTATION.pdf     Printable documentation
  LICENSE_INFORMATION.md License summary and package license table
  sbom.cdx.json         CycloneDX SBOM for runtime and build packages
  screenshots/          Application screenshots used in this README
  documentation.css     Styling used for DOCUMENTATION.pdf
dist/                   Built Windows installer and unpacked app (generated)
AGENTS.md               Build, release and development guide for AI agents
.editorconfig           Editor formatting defaults
```
