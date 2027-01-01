'use strict'

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, clipboard } = require('electron')
const fs = require('fs')
const path = require('path')

let mainWindow = null
let pendingFilePath = null

function findSvgArgument (argv) {
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg || arg.startsWith('-')) continue
    if (arg.toLowerCase().endsWith('.svg') && fs.existsSync(arg)) {
      return path.resolve(arg)
    }
  }
  return null
}

async function readSvgFile (filePath) {
  const content = await fs.promises.readFile(filePath, 'utf8')
  return {
    filePath,
    fileName: path.basename(filePath),
    content
  }
}

async function sendFileOpen (filePath) {
  try {
    const data = await readSvgFile(filePath)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('file-open', data)
    }
  } catch (err) {
    dialog.showErrorBox('Could not open SVG', String(err.message || err))
  }
}

function createWindow () {
  const iconPng = path.join(__dirname, '..', 'assets', 'icons', 'icon.png')
  const iconIco = path.join(__dirname, '..', '..', 'build', 'icon.ico')

  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1080,
    minHeight: 720,
    show: false,
    backgroundColor: '#0b1220',
    title: 'Drag Knife Calculator',
    icon: fs.existsSync(iconIco) ? iconIco : (fs.existsSync(iconPng) ? iconPng : undefined),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'))

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingFilePath) {
      sendFileOpen(pendingFilePath)
      pendingFilePath = null
    }
  })

  // Open external links in the system browser instead of a new Electron window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function sendMenuAction (action) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu-action', action)
  }
}

function buildMenu () {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Open SVG…',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendMenuAction('open-svg')
        },
        { type: 'separator' },
        {
          label: 'Save G-code As…',
          accelerator: 'CmdOrCtrl+S',
          click: () => sendMenuAction('save-gcode')
        },
        {
          label: 'Export SVG As…',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => sendMenuAction('export-svg')
        },
        { type: 'separator' },
        { label: 'Exit', accelerator: 'Alt+F4', click: () => app.quit() }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: '2D Toolpath View',
          accelerator: 'CmdOrCtrl+1',
          click: () => sendMenuAction('view-2d')
        },
        {
          label: '3D Cut Simulator',
          accelerator: 'CmdOrCtrl+2',
          click: () => sendMenuAction('view-3d')
        },
        { type: 'separator' },
        {
          label: 'Fit Drawing to Window',
          accelerator: 'CmdOrCtrl+0',
          click: () => sendMenuAction('fit-view')
        },
        {
          label: 'Load Calibration Pattern',
          click: () => sendMenuAction('load-calibration')
        },
        {
          label: 'Reset Settings to Defaults',
          accelerator: 'CmdOrCtrl+R',
          click: () => sendMenuAction('reset-settings')
        },
        { type: 'separator' },
        { role: 'toggleDevTools' },
        {
          role: 'reload',
          accelerator: 'F5'
        }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About Drag Knife Calculator',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About Drag Knife Calculator',
              message: 'Drag Knife Calculator ' + app.getVersion(),
              detail: 'Converts SVG artwork into Mach3-compatible drag-knife G-code.\n\nFeatures: knife profiles with per-knife calibration, a 3D cut simulator with trailing-blade kinematics, 2D toolpath preview, feed rates, depths, corner rotation threshold, path precision, mirroring, material border cutting, SVG export and G-code export.'
            })
          }
        }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

ipcMain.handle('open-svg-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open SVG',
    properties: ['openFile'],
    filters: [
      { name: 'SVG files', extensions: ['svg'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })
  if (result.canceled || !result.filePaths.length) {
    return { canceled: true }
  }
  try {
    return Object.assign({ canceled: false }, await readSvgFile(result.filePaths[0]))
  } catch (err) {
    return { canceled: false, error: String(err.message || err) }
  }
})

ipcMain.handle('save-gcode', async (event, payload) => {
  const defaultName = (payload && payload.defaultName) || 'dragknife.gcode'
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save G-code',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    buttonLabel: 'Save G-code',
    filters: [
      { name: 'Mach3 G-code', extensions: ['tap', 'nc', 'gcode', 'txt'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  try {
    await fs.promises.writeFile(result.filePath, payload.content, 'utf8')
    return { canceled: false, filePath: result.filePath }
  } catch (err) {
    return { canceled: false, error: String(err.message || err) }
  }
})

ipcMain.handle('save-svg', async (event, payload) => {
  const defaultName = (payload && payload.defaultName) || 'dragknife-preview.svg'
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export SVG',
    defaultPath: path.join(app.getPath('documents'), defaultName),
    buttonLabel: 'Export SVG',
    filters: [
      { name: 'Scalable Vector Graphics', extensions: ['svg'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  try {
    await fs.promises.writeFile(result.filePath, payload.content, 'utf8')
    return { canceled: false, filePath: result.filePath }
  } catch (err) {
    return { canceled: false, error: String(err.message || err) }
  }
})

ipcMain.handle('copy-text', (event, text) => {
  clipboard.writeText(String(text || ''))
  return true
})

ipcMain.handle('app-info', () => {
  return {
    name: app.getName(),
    version: app.getVersion()
  }
})

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (event, argv) => {
    const svg = findSvgArgument(argv)
    if (svg) sendFileOpen(svg)
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    if (mainWindow) sendFileOpen(filePath)
    else pendingFilePath = filePath
  })

  app.whenReady().then(() => {
    pendingFilePath = findSvgArgument(process.argv)
    buildMenu()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
