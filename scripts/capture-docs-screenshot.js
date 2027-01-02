'use strict'

const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('fs')
const os = require('os')
const path = require('path')

const rootDir = path.resolve(__dirname, '..')
const screenshotsDir = path.join(rootDir, 'docs', 'screenshots')
const restoredProjectPath = path.join(rootDir, 'samples', 'exported-project.svg')
const ordinarySvgPath = path.join(rootDir, 'samples', 'overcut-fills.svg')
const multipleObjectsPath = path.join(rootDir, 'samples', 'multiple-objects.svg')
const exportedSvgPath = path.join(os.tmpdir(), 'drag-knife-calculator-screenshot-export.svg')
const profileDir = path.join(os.tmpdir(), 'drag-knife-calculator-screenshot-profile-' + process.pid)

app.setPath('userData', profileDir)
app.on('window-all-closed', function () {
  // Keep the script alive between screenshot windows; capture() quits explicitly.
})

let windowSequence = 0

function delay (ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms) })
}

function createWindow () {
  windowSequence += 1
  return new BrowserWindow({
    width: 1480,
    height: 940,
    show: false,
    backgroundColor: '#0b1220',
    webPreferences: {
      preload: path.join(rootDir, 'src', 'main', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      partition: 'docs-screenshot-' + windowSequence,
      offscreen: true
    }
  })
}

async function waitFor (win, label, expression, timeoutMs) {
  const deadline = Date.now() + (timeoutMs || 15000)
  while (Date.now() < deadline) {
    try {
      if (await win.webContents.executeJavaScript(expression)) return
    } catch (err) {
      // Reloads briefly destroy the execution context; try again.
    }
    await delay(80)
  }
  throw new Error('Timed out waiting for screenshot state: ' + label)
}

async function openSvg (win, filePath) {
  await win.loadFile(path.join(rootDir, 'src', 'renderer', 'index.html'))
  await waitFor(win, 'app ready', "!!window.DragKnifeConverter && !!document.getElementById('orderList')")
  win.webContents.send('file-open', {
    filePath: filePath,
    fileName: path.basename(filePath),
    content: fs.readFileSync(filePath, 'utf8')
  })
  await waitFor(win, 'SVG loaded', "window.DragKnifeConverter.getState().hasSource && document.querySelectorAll('#orderList .order-item').length > 0")
  await delay(250)
}

async function openEmpty (win) {
  await win.loadFile(path.join(rootDir, 'src', 'renderer', 'index.html'))
  await waitFor(win, 'app ready', "!!window.DragKnifeConverter && !!document.getElementById('orderList')")
  await delay(250)
}

async function capturePage (win, fileName) {
  await win.webContents.executeJavaScript(`(() => {
    const toast = document.getElementById('toast')
    if (toast && toast.parentNode) toast.parentNode.removeChild(toast)
  })()`)
  await delay(350)
  const image = await win.webContents.capturePage()
  if (image.isEmpty()) throw new Error('Electron returned an empty screenshot for ' + fileName)
  fs.writeFileSync(path.join(screenshotsDir, fileName), image.toPNG())
  console.log('Captured', fileName)
}

async function withWindow (run) {
  const win = createWindow()
  try {
    await run(win)
  } finally {
    win.destroy()
    await delay(120)
  }
}

async function setSetting (win, key, value) {
  try {
    await win.webContents.executeJavaScript(`(() => {
      const input = document.querySelector('[data-setting="${key}"]')
      if (!input) throw new Error('Missing setting input: ${key}')
      if (input.type === 'checkbox') {
        input.checked = ${JSON.stringify(!!value)}
        input.dispatchEvent(new Event('change', { bubbles: true }))
      } else {
        input.value = ${JSON.stringify(String(value))}
        input.dispatchEvent(new Event('change', { bubbles: true }))
      }
    })()`)
  } catch (err) {
    console.error('setSetting failed:', key, value, err && err.stack ? err.stack : err)
    throw err
  }
  await delay(120)
}

async function scrollSidebarTo (win, selector, block) {
  await win.webContents.executeJavaScript(`(() => {
    const sidebar = document.querySelector('.sidebar')
    const target = document.querySelector(${JSON.stringify(selector)})
    if (!sidebar || !target) return
    const sb = sidebar.getBoundingClientRect()
    const tb = target.getBoundingClientRect()
    let delta = tb.top - sb.top
    if (${JSON.stringify(block || 'start')} === 'center') delta -= (sidebar.clientHeight - target.getBoundingClientRect().height) / 2
    else delta -= 14
    sidebar.scrollTop = sidebar.scrollTop + delta
  })()`)
  await delay(200)
}

async function captureEmptyState () {
  await withWindow(async function (win) {
    await openEmpty(win)
    await capturePage(win, 'startup-empty-state.png')
  })
}

async function captureRestoredProject () {
  await withWindow(async function (win) {
    await openSvg(win, restoredProjectPath)
    await waitFor(win, 'Save button visible', "!document.getElementById('btnSaveSvg').classList.contains('hidden')")
    await capturePage(win, '2d-toolpath.png')
  })
}

async function captureAfterExport () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await win.webContents.executeJavaScript("document.getElementById('btnExportSvg').click()")
    await waitFor(win, 'export finished',
      "!document.getElementById('btnSaveSvg').classList.contains('hidden') && document.getElementById('toast').textContent.indexOf('Exported SVG to ') === 0")
    const exportedSvg = fs.readFileSync(exportedSvgPath, 'utf8')
    if (exportedSvg.indexOf('<metadata id="dragknife-project">') < 0) {
      throw new Error('The export did not include drag-knife project metadata.')
    }
    await capturePage(win, '2d-toolpath-after-export.png')
  })
}

async function captureToolpathQuality () {
  await withWindow(async function (win) {
    await openSvg(win, multipleObjectsPath)
    await setSetting(win, 'show_fills', true)
    await scrollSidebarTo(win, '.card:nth-of-type(4)', 'start')
    await capturePage(win, '2d-toolpath-quality.png')
  })
}

async function captureOvercut () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await setSetting(win, 'leadin_mode', 'extend')
    await setSetting(win, 'leadin_distance', '2.5')
    await setSetting(win, 'overcut_mode', 'extend')
    await setSetting(win, 'overcut_distance', '2.5')
    await setSetting(win, 'show_fills', true)
    await scrollSidebarTo(win, '.overcut-card', 'start')
    await capturePage(win, '2d-overcut.png')
  })
}

async function capturePathDetails () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await win.webContents.executeJavaScript(`(() => {
      const row = document.querySelector('#orderList .order-item[data-path-id="p0"]') ||
        document.querySelector('#orderList .order-item')
      if (row) row.click()
    })()`)
    await delay(150)
    await win.webContents.executeJavaScript(`(() => {
      const direction = document.getElementById('path_direction')
      direction.value = 'reversed'
      direction.dispatchEvent(new Event('change', { bubbles: true }))
      const leadInType = document.getElementById('path_leadin_type')
      leadInType.value = 'extend'
      leadInType.dispatchEvent(new Event('change', { bubbles: true }))
      const leadInLength = document.getElementById('path_leadin_length')
      leadInLength.value = '1.5'
      leadInLength.dispatchEvent(new Event('change', { bubbles: true }))
      const leadOutType = document.getElementById('path_leadout_type')
      leadOutType.value = 'extend'
      leadOutType.dispatchEvent(new Event('change', { bubbles: true }))
      const leadOutLength = document.getElementById('path_leadout_length')
      leadOutLength.value = '1.5'
      leadOutLength.dispatchEvent(new Event('change', { bubbles: true }))
      const offset = document.getElementById('path_entry_offset')
      offset.value = String(Math.min(40, Number(offset.max) || 40))
      offset.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await delay(200)
    await scrollSidebarTo(win, '.path-details-card', 'center')
    await capturePage(win, '2d-path-details.png')
  })
}

async function captureCutOrder () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await scrollSidebarTo(win, '.order-card', 'start')
    await capturePage(win, '2d-cut-order.png')
  })
}

async function captureOptimizeDialog () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await scrollSidebarTo(win, '.order-card', 'start')
    await win.webContents.executeJavaScript(`(() => {
      document.getElementById('btnOptimizeOrder').click()
      const check = (key) => {
        const input = document.querySelector('[data-opt-setting="' + key + '"]')
        if (input) input.checked = true
      }
      check('optimize_inner_first')
      check('reduce_swivel')
    })()`)
    await delay(250)
    await capturePage(win, '2d-optimize-order.png')
  })
}

async function captureInitialAlignment () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await setSetting(win, 'initial_align_enabled', true)
    await setSetting(win, 'initial_align_x', '10')
    await setSetting(win, 'initial_align_below', '8')
    await setSetting(win, 'initial_align_length', '25')
    await win.webContents.executeJavaScript('window.DragKnifeConverter.fitToView()')
    await delay(200)
    await scrollSidebarTo(win, '.align-card', 'center')
    await capturePage(win, '2d-initial-alignment.png')
  })
}

async function captureGcodeOutputResize () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await win.webContents.executeJavaScript(`(() => {
      const resizer = document.getElementById('gcodeResizer')
      resizer.focus()
      for (let i = 0; i < 4; i++) {
        resizer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true }))
      }
      document.getElementById('gcodeText').scrollTop = 0
    })()`)
    await delay(350)
    await capturePage(win, 'gcode-output-resize.png')
  })
}

async function captureCalibration () {
  await withWindow(async function (win) {
    await openEmpty(win)
    await win.webContents.executeJavaScript("document.getElementById('btnCalibSvg').click()")
    await waitFor(win, 'calibration loaded', "window.DragKnifeConverter.getState().hasSource && document.querySelectorAll('#orderList .order-item').length > 0")
    await win.webContents.executeJavaScript(`(() => {
      const details = document.getElementById('calibDetails')
      if (details) details.open = true
      const radius = document.getElementById('calibRadius')
      if (radius) radius.value = '0.35'
      const sidebar = document.querySelector('.sidebar')
      if (sidebar) sidebar.scrollTop = 0
    })()`)
    await delay(250)
    await capturePage(win, '2d-calibration.png')
  })
}

async function prepare3d (win, sourcePath) {
  await openSvg(win, sourcePath)
  await win.webContents.executeJavaScript("document.getElementById('tab3d').click()")
  await waitFor(win, '3D simulator ready',
    "window.CutSimulator3D && window.CutSimulator3D.getState().initialized && window.CutSimulator3D.getState().active && window.CutSimulator3D.getState().moveCount > 0")
  await delay(500)
}

async function setSlider (win, value) {
  await win.webContents.executeJavaScript(`(() => {
    const slider = document.getElementById('simSlider')
    slider.value = ${JSON.stringify(String(value))}
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await delay(150)
}

async function capture3dOverview () {
  await withWindow(async function (win) {
    await prepare3d(win, ordinarySvgPath)
    const target = await win.webContents.executeJavaScript(`(() => {
      const slider = document.getElementById('simSlider')
      for (let i = 320; i <= 620; i += 2) {
        slider.value = String(i)
        slider.dispatchEvent(new Event('input', { bubbles: true }))
        const current = window.CutSimulator3D.getState().current
        if (current && (current.type === 'cut' || current.type === 'arcCut') && current.contact) return i
      }
      return 450
    })()`)
    await setSlider(win, target)
    await delay(300)
    await capturePage(win, '3d-overview.png')
  })
}

async function capture3dFollowKnife () {
  await withWindow(async function (win) {
    await prepare3d(win, ordinarySvgPath)
    const target = await win.webContents.executeJavaScript(`(() => {
      const slider = document.getElementById('simSlider')
      let first = null
      for (let i = 80; i <= 950; i += 1) {
        slider.value = String(i)
        slider.dispatchEvent(new Event('input', { bubbles: true }))
        const current = window.CutSimulator3D.getState().current
        if (current && current.type === 'turn' && current.contact) {
          if (!first) first = i
          if (i >= 250) return i
        }
      }
      return first || 300
    })()`)
    await setSlider(win, target)
    await win.webContents.executeJavaScript("document.getElementById('simFollow').click()")
    await delay(400)
    await capturePage(win, '3d-follow-knife.png')
  })
}

async function capture3dWarning () {
  await withWindow(async function (win) {
    await openSvg(win, ordinarySvgPath)
    await setSetting(win, 'rot_depth', '0.6')
    await win.webContents.executeJavaScript("document.getElementById('tab3d').click()")
    await waitFor(win, '3D warning visible',
      "window.CutSimulator3D && window.CutSimulator3D.getState().initialized && window.CutSimulator3D.getState().active && !document.getElementById('simWarning').classList.contains('hidden')")
    await delay(300)
    await setSlider(win, 300)
    await delay(300)
    await capturePage(win, '3d-depth-warning.png')
  })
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

  await captureEmptyState()
  await captureRestoredProject()
  await captureAfterExport()
  await captureToolpathQuality()
  await captureOvercut()
  await capturePathDetails()
  await captureCutOrder()
  await captureOptimizeDialog()
  await captureInitialAlignment()
  await captureGcodeOutputResize()
  await captureCalibration()
  await capture3dOverview()
  await capture3dFollowKnife()
  await capture3dWarning()
}

app.whenReady().then(capture).then(function () {
  try {
    fs.rmSync(exportedSvgPath, { force: true })
  } catch (err) {
    // Ignore temporary file cleanup failures.
  }
  app.quit()
}).catch(function (err) {
  console.error(err)
  app.exit(1)
})

app.on('quit', function () {
  try {
    fs.rmSync(profileDir, { recursive: true, force: true })
  } catch (err) {
    // Ignore temporary profile cleanup failures.
  }
})
