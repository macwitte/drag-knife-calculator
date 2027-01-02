'use strict'

const { app, BrowserWindow, Menu, dialog, ipcMain, clipboard, session } = require('electron')
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

const RENDERER_INDEX_PATH = path.join(__dirname, '..', 'renderer', 'index.html')
const RENDERER_URL = pathToFileURL(RENDERER_INDEX_PATH).href

let mainWindow = null
let pendingFilePath = null
let lastDirectory = null

function dialogStatePath () {
  return path.join(app.getPath('userData'), 'dialog-state.json')
}

function getLastDirectory () {
  if (lastDirectory === null) {
    lastDirectory = ''
    try {
      const parsed = JSON.parse(fs.readFileSync(dialogStatePath(), 'utf8'))
      if (parsed && typeof parsed.lastDirectory === 'string' && path.isAbsolute(parsed.lastDirectory)) {
        lastDirectory = parsed.lastDirectory
      }
    } catch (err) {
      // First launch or unreadable state: fall back to the documents folder.
    }
  }
  if (lastDirectory) {
    try {
      if (fs.statSync(lastDirectory).isDirectory()) return lastDirectory
    } catch (err) {
      // Remembered folder no longer exists.
    }
    lastDirectory = ''
  }
  return ''
}

async function rememberDirectory (filePath) {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) return
  const directory = path.dirname(filePath)
  lastDirectory = directory
  try {
    const stateFile = dialogStatePath()
    await fs.promises.mkdir(path.dirname(stateFile), { recursive: true })
    await fs.promises.writeFile(stateFile, JSON.stringify({ lastDirectory: directory }, null, 2), 'utf8')
  } catch (err) {
    // Persistence is best-effort; the in-memory directory still works.
  }
}

function findSvgArgument (argv) {
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg || arg.startsWith('-')) continue
    if (arg.toLowerCase().endsWith('.svg') && fs.existsSync(arg)) {
      try {
        if (fs.statSync(arg).isFile()) return path.resolve(arg)
      } catch (err) {
        // Ignore inaccessible command-line arguments.
      }
    }
  }
  return null
}

function isTrustedSender (event) {
  if (!event || !mainWindow || mainWindow.isDestroyed()) return false
  if (event.sender !== mainWindow.webContents) return false
  const frame = event.senderFrame
  if (!frame || frame !== mainWindow.webContents.mainFrame) return false
  return frame.url === RENDERER_URL
}

function requireTrustedSender (event) {
  if (!isTrustedSender(event)) {
    throw new Error('Unauthorized IPC sender')
  }
}

function sanitizeDefaultName (value, fallback) {
  const raw = typeof value === 'string' ? value : ''
  const base = path.basename(raw.replace(/\\/g, '/'))
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
  return base || fallback
}

function validateSavePayload (payload) {
  if (!payload || typeof payload !== 'object') return null
  if (typeof payload.content !== 'string') return null
  return payload
}

async function readSvgFile (filePath) {
  const content = await fs.promises.readFile(filePath, 'utf8')
  await rememberDirectory(filePath)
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
  const iconIco = path.join(__dirname, '..', 'assets', 'icons', 'icon.ico')
  const windowOptions = {
    width: 1480,
    height: 940,
    minWidth: 1080,
    minHeight: 720,
    show: false,
    backgroundColor: '#0b1220',
    title: 'Drag Knife Calculator',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false
    }
  }
  if (!app.isPackaged && fs.existsSync(iconIco)) {
    windowOptions.icon = iconIco
  }
  mainWindow = new BrowserWindow(windowOptions)

  mainWindow.loadFile(RENDERER_INDEX_PATH)

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingFilePath) {
      sendFileOpen(pendingFilePath)
      pendingFilePath = null
    }
  })

  // Keep the window locked to the local application page.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== RENDERER_URL) event.preventDefault()
  })
  mainWindow.webContents.on('will-redirect', (event, url) => {
    if (url !== RENDERER_URL) event.preventDefault()
  })
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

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
          accelerator: app.isPackaged ? 'CmdOrCtrl+R' : 'CmdOrCtrl+Alt+R',
          click: () => sendMenuAction('reset-settings')
        }
      ].concat(app.isPackaged ? [] : [
        { type: 'separator' },
        { role: 'toggleDevTools' },
        {
          role: 'reload',
          accelerator: 'CmdOrCtrl+R'
        }
      ])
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

ipcMain.handle('open-svg-dialog', async (event) => {
  requireTrustedSender(event)
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open SVG',
    defaultPath: getLastDirectory() || app.getPath('documents'),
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
  requireTrustedSender(event)
  const data = validateSavePayload(payload)
  if (!data) return { canceled: false, error: 'Invalid save request.' }
  const defaultName = sanitizeDefaultName(data.defaultName, 'dragknife.gcode')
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
    await fs.promises.writeFile(result.filePath, data.content, 'utf8')
    return { canceled: false, filePath: result.filePath }
  } catch (err) {
    return { canceled: false, error: String(err.message || err) }
  }
})

ipcMain.handle('save-svg', async (event, payload) => {
  requireTrustedSender(event)
  const data = validateSavePayload(payload)
  if (!data) return { canceled: false, error: 'Invalid save request.' }
  const defaultName = sanitizeDefaultName(data.defaultName, 'dragknife-preview.svg')
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export SVG',
    defaultPath: path.join(getLastDirectory() || app.getPath('documents'), defaultName),
    buttonLabel: 'Export SVG',
    filters: [
      { name: 'Scalable Vector Graphics', extensions: ['svg'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  try {
    await fs.promises.writeFile(result.filePath, data.content, 'utf8')
    await rememberDirectory(result.filePath)
    return { canceled: false, filePath: result.filePath }
  } catch (err) {
    return { canceled: false, error: String(err.message || err) }
  }
})

ipcMain.handle('overwrite-svg', async (event, payload) => {
  requireTrustedSender(event)
  if (!payload || typeof payload.filePath !== 'string' || !path.isAbsolute(payload.filePath) ||
      path.extname(payload.filePath).toLowerCase() !== '.svg' || typeof payload.content !== 'string') {
    return { canceled: false, error: 'Invalid SVG save request.' }
  }
  try {
    const target = await fs.promises.stat(payload.filePath)
    if (!target.isFile()) return { canceled: false, error: 'The current SVG path is not a file.' }
    await fs.promises.writeFile(payload.filePath, payload.content, 'utf8')
    await rememberDirectory(payload.filePath)
    return { canceled: false, filePath: payload.filePath }
  } catch (err) {
    return { canceled: false, error: String(err.message || err) }
  }
})

ipcMain.handle('copy-text', (event, text) => {
  requireTrustedSender(event)
  clipboard.writeText(String(text || ''))
  return true
})

ipcMain.handle('app-info', (event) => {
  requireTrustedSender(event)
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

  app.on('web-contents-created', (event, contents) => {
    contents.on('will-attach-webview', (e) => e.preventDefault())
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  })

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      callback(false)
    })
    session.defaultSession.setPermissionCheckHandler(() => false)
    if (typeof session.defaultSession.setDevicePermissionHandler === 'function') {
      session.defaultSession.setDevicePermissionHandler(() => false)
    }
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
