'use strict'

const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('fs')
const os = require('os')
const path = require('path')

const rootDir = path.resolve(__dirname, '..')
const screenshotsDir = path.join(rootDir, 'docs', 'screenshots')
const restoredProjectPath = path.join(rootDir, 'samples', 'exported-project.svg')
const ordinarySvgPath = path.join(rootDir, 'samples', 'overcut-fills.svg')
const exportedSvgPath = path.join(os.tmpdir(), 'drag-knife-calculator-screenshot-export.svg')

function delay (ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms) })
}

function createWindow () {
  return new BrowserWindow({
    width: 1480,
    height: 940,
    show: true,
    backgroundColor: '#0b1220',
    webPreferences: {
      preload: path.join(rootDir, 'src', 'main', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
}

async function openSvg (win, filePath) {
  await win.loadFile(path.join(rootDir, 'src', 'renderer', 'index.html'))
  win.webContents.send('file-open', {
    filePath,
    fileName: path.basename(filePath),
    content: fs.readFileSync(filePath, 'utf8')
  })
}

async function waitForUi (win, condition) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const state = await win.webContents.executeJavaScript(`(() => {
      const visible = (id) => {
        const element = document.getElementById(id)
        return !!element && !element.classList.contains('hidden')
      }
      const enabled = (id) => {
        const element = document.getElementById(id)
        return !!element && !element.disabled
      }
      const toast = document.getElementById('toast')
      return {
        saveVisible: visible('btnSaveSvg'),
        exportEnabled: enabled('btnExportSvg'),
        gcodeEnabled: enabled('btnSaveGcode'),
        copyEnabled: enabled('btnCopy'),
        exportToast: !!toast && toast.textContent.indexOf('Exported SVG to ') === 0
      }
    })()`)
    if (condition(state)) return state
    await delay(100)
  }
  throw new Error('The application did not reach the expected screenshot state.')
}

async function capturePage (win, outputPath) {
  await win.webContents.executeJavaScript("document.getElementById('toast').classList.remove('visible')")
  await delay(300)
  const image = await win.webContents.capturePage()
  if (image.isEmpty()) throw new Error('Electron returned an empty application screenshot.')
  fs.writeFileSync(outputPath, image.toPNG())
}

async function captureRestoredProject () {
  const win = createWindow()
  try {
    await openSvg(win, restoredProjectPath)
    await waitForUi(win, (state) => state.saveVisible && state.gcodeEnabled && state.copyEnabled)
    await capturePage(win, path.join(screenshotsDir, '2d-toolpath.png'))
    return win
  } catch (err) {
    win.destroy()
    throw err
  }
}

async function captureAfterExport () {
  const win = createWindow()
  try {
    await openSvg(win, ordinarySvgPath)
    await waitForUi(win, (state) => state.exportEnabled && state.gcodeEnabled && state.copyEnabled)
    await win.webContents.executeJavaScript("document.getElementById('btnExportSvg').click()")
    await waitForUi(win, (state) => state.saveVisible && state.gcodeEnabled && state.copyEnabled && state.exportToast)
    const exportedSvg = fs.readFileSync(exportedSvgPath, 'utf8')
    if (exportedSvg.indexOf('<metadata id="dragknife-project">') < 0) {
      throw new Error('The export did not include drag-knife project metadata.')
    }
    await capturePage(win, path.join(screenshotsDir, '2d-toolpath-after-export.png'))
  } finally {
    win.destroy()
  }
}

async function capture () {
  ipcMain.handle('app-info', function () {
    return { name: 'Drag Knife Calculator', version: require('../package.json').version }
  })
  ipcMain.handle('save-svg', async function (event, payload) {
    if (!payload || typeof payload.content !== 'string') {
      return { canceled: false, error: 'Invalid screenshot export request.' }
    }
    await fs.promises.writeFile(exportedSvgPath, payload.content, 'utf8')
    return { canceled: false, filePath: exportedSvgPath }
  })

  const restoredProjectWindow = await captureRestoredProject()
  try {
    await captureAfterExport()
  } finally {
    restoredProjectWindow.destroy()
  }
}

app.whenReady().then(capture).then(function () {
  app.quit()
}).catch(function (err) {
  console.error(err)
  app.exit(1)
})
