'use strict'

const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('fs')
const path = require('path')

const rootDir = path.resolve(__dirname, '..')
const samplePath = path.join(rootDir, 'samples', 'exported-project.svg')
const screenshotPath = path.join(rootDir, 'docs', 'screenshots', '2d-toolpath.png')

function delay (ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms) })
}

async function capture () {
  ipcMain.handle('app-info', function () {
    return { name: 'Drag Knife Calculator', version: require('../package.json').version }
  })

  const win = new BrowserWindow({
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

  await win.loadFile(path.join(rootDir, 'src', 'renderer', 'index.html'))
  win.webContents.send('file-open', {
    filePath: samplePath,
    fileName: path.basename(samplePath),
    content: fs.readFileSync(samplePath, 'utf8')
  })

  let state = null
  for (let attempt = 0; attempt < 100; attempt++) {
    state = await win.webContents.executeJavaScript(`(() => {
      const save = document.getElementById('btnSaveSvg')
      const gcode = document.getElementById('btnSaveGcode')
      const copy = document.getElementById('btnCopy')
      return {
        saveVisible: !!save && !save.classList.contains('hidden'),
        gcodeVisible: !!gcode && !gcode.disabled,
        copyVisible: !!copy && !copy.disabled
      }
    })()`)
    if (state.saveVisible && state.gcodeVisible && state.copyVisible) break
    await delay(100)
  }

  if (!state || !state.saveVisible || !state.gcodeVisible || !state.copyVisible) {
    win.destroy()
    throw new Error('Expected SVG Save, Save G-code and Copy buttons were not visible.')
  }

  await delay(400)
  const image = await win.webContents.capturePage()
  if (image.isEmpty()) {
    win.destroy()
    throw new Error('Electron returned an empty application screenshot.')
  }
  fs.writeFileSync(screenshotPath, image.toPNG())
  win.destroy()
}

app.whenReady().then(capture).then(function () {
  app.quit()
}).catch(function (err) {
  console.error(err)
  app.exit(1)
})
