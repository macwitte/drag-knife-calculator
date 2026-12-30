# Drag Knife Calculator

A complete Electron desktop application that converts SVG artwork into
Mach3-compatible **drag-knife G-code**.

It is based on the `eval/` Drag Knife Path Converter prototype and adds:

- Native Electron window, application menu and file dialogs
- Open SVG via dialog, drag & drop, or command line / file association
- Paper.js canvas preview with pan (drag), zoom (wheel / buttons) and fit
- Drag-knife toolpath generation with trailing-blade offset, path sorting,
  start-point selection, corner rotation arcs and G2/G3 arc output
- All converter settings:
  - Knife offset, XY and Z feed rates
  - Move, rotation and cut depth
  - Material thickness (G-code header comment)
  - Precision, curve quality, angle threshold
  - Mirror X, cut material border, show artwork overlay
- G-code output with proper XY feed-rate restoration after Z moves
- Copy G-code, save G-code (`.tap`, `.nc`, `.gcode`, `.txt`)
- Export generated toolpath as SVG
- Settings persistence between launches
- Windows NSIS installer configuration (x64)

## Run from source

```powershell
cd C:\dev\projects\dragknife-simulator\dkc
npm install
npm start
```

You can also open an SVG directly:

```powershell
npm start -- "C:\path\to\drawing.svg"
```

## Build Windows installer

```powershell
npm run dist:win
```

Build output:

```text
dist\Drag-Knife-Calculator-Setup-1.0.0.exe
dist\win-unpacked\Drag Knife Calculator.exe
```

The installer is a standard per-user NSIS installer that lets the user choose
the installation directory and creates desktop and Start Menu shortcuts.

## Project layout

```text
dkc/
  main.js                 Electron main process (window, menu, IPC, dialogs)
  preload.js              Safe bridge for renderer (context isolated)
  renderer/
    index.html            Application UI
    styles.css            Dark desktop UI theme
    app.js                UI bindings, file handling, settings persistence
    converter.js          Paper.js drag-knife path + G-code engine
  assets/
    paper-full.js         Paper.js library
    icon.png              Window/application icon
    sample-rectangle.svg  Sample artwork
  build/
    icon.ico              Windows executable / installer icon
  dist/                   Built Windows installer and unpacked app
```
