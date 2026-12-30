/* global DragKnifeConverter */
(function () {
  'use strict'

  const converter = window.DragKnifeConverter
  const api = window.api

  const STORAGE_KEY = 'drag-knife-calculator.settings.v1'
  const $ = (id) => document.getElementById(id)

  let toastTimer = null
  let settingsSaveTimer = null
  let resizeRaf = null
  let dragDepth = 0

  const els = {}

  function cacheElements () {
    ;[
      'btnOpen', 'btnOpenEmpty', 'btnExportSvg', 'btnSaveGcode', 'btnCopy',
      'btnCopySmall', 'btnSaveSmall', 'btnReset', 'btnFit', 'btnZoomIn', 'btnZoomOut',
      'dropZone', 'dropZoneLabel', 'dropOverlay', 'emptyState', 'canvasArea', 'canvas',
      'gcodeText', 'toast', 'fileBadge', 'materialDims', 'statPaths', 'statLines',
      'statLength', 'statTime'
    ].forEach(function (id) { els[id] = $(id) })
  }

  function loadStoredSettings () {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (!raw) return {}
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch (err) {
      return {}
    }
  }

  function saveStoredSettings (settings) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch (err) {
      // Ignore storage failures (e.g. disabled storage).
    }
  }

  function syncInputsFromSettings (settings) {
    const inputs = document.querySelectorAll('[data-setting]')
    inputs.forEach(function (input) {
      const key = input.getAttribute('data-setting')
      if (!(key in settings)) return
      if (input.type === 'checkbox') {
        input.checked = !!settings[key]
      } else if (document.activeElement !== input) {
        input.value = settings[key]
      }
    })
  }

  function setInputValues (settings) {
    const inputs = document.querySelectorAll('[data-setting]')
    inputs.forEach(function (input) {
      const key = input.getAttribute('data-setting')
      if (!(key in settings)) return
      if (input.type === 'checkbox') {
        input.checked = !!settings[key]
      } else {
        input.value = settings[key]
      }
    })
  }

  function collectPartialSettingsFromInput (input) {
    const key = input.getAttribute('data-setting')
    const partial = {}
    if (input.type === 'checkbox') {
      partial[key] = input.checked
    } else {
      if (input.value === '' || input.value === '-') return null
      const val = parseFloat(input.value)
      if (!Number.isFinite(val)) return null
      partial[key] = val
    }
    return partial
  }

  function applyPartialFromInput (input, syncInput) {
    const partial = collectPartialSettingsFromInput(input)
    if (!partial) return
    const applied = converter.applySettings(partial)
    if (syncInput) syncInputsFromSettings(applied)
    scheduleSettingsSave(applied)
  }

  function scheduleSettingsSave (settings) {
    if (settingsSaveTimer) window.clearTimeout(settingsSaveTimer)
    settingsSaveTimer = window.setTimeout(function () {
      saveStoredSettings(settings)
    }, 150)
  }

  function showToast (message, type) {
    const toast = els.toast
    if (!toast) return
    toast.textContent = message
    toast.className = 'toast visible' + (type ? ' ' + type : '')
    if (toastTimer) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('visible')
    }, 3200)
  }

  function formatLength (mm) {
    if (!Number.isFinite(mm)) return '0 mm'
    if (mm >= 1000) return (mm / 1000).toFixed(2) + ' m'
    return mm.toFixed(1) + ' mm'
  }

  function formatDuration (minutes) {
    if (!Number.isFinite(minutes) || minutes <= 0) return '0:00'
    const totalSeconds = Math.round(minutes * 60)
    const h = Math.floor(totalSeconds / 3600)
    const m = Math.floor((totalSeconds % 3600) / 60)
    const s = totalSeconds % 60
    if (h > 0) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
    return m + ':' + String(s).padStart(2, '0')
  }

  function updateUiFromState (state) {
    const hasSource = !!state.hasSource
    const hasGcode = !!(state.gcode && state.gcode.length)

    els.emptyState.classList.toggle('hidden', hasSource)
    els.gcodeText.value = state.gcode || ''
    if (!hasSource || els.gcodeText.scrollTop === 0) els.gcodeText.scrollTop = 0

    if (hasSource) {
      els.fileBadge.textContent = state.fileName || 'Untitled'
      els.fileBadge.classList.add('active')
      els.dropZoneLabel.textContent = state.fileName || 'SVG loaded'
    } else {
      els.fileBadge.textContent = 'No file'
      els.fileBadge.classList.remove('active')
      els.dropZoneLabel.textContent = 'Drop an SVG here or click to browse'
    }

    const stats = state.stats
    if (hasSource && stats) {
      els.materialDims.textContent = stats.width.toFixed(1) + ' × ' + stats.height.toFixed(1) + ' mm'
      els.statPaths.textContent = String(stats.pathCount)
      els.statLines.textContent = String(stats.gcodeLines)
      els.statLength.textContent = formatLength(stats.toolpathLength)
      els.statTime.textContent = formatDuration(stats.estimatedMinutes)
    } else {
      els.materialDims.textContent = '—'
      els.statPaths.textContent = '0'
      els.statLines.textContent = '0'
      els.statLength.textContent = '0 mm'
      els.statTime.textContent = '0:00'
    }

    els.btnExportSvg.disabled = !hasSource
    els.btnSaveGcode.disabled = !hasGcode
    els.btnSaveSmall.disabled = !hasGcode
    els.btnCopy.disabled = !hasGcode
    els.btnCopySmall.disabled = !hasGcode
    els.btnFit.disabled = !hasSource
    els.btnZoomIn.disabled = !hasSource
    els.btnZoomOut.disabled = !hasSource
  }

  function loadSvgContent (svgText, name) {
    try {
      converter.loadSvgText(svgText, name)
      if (name) showToast('Loaded ' + name, 'success')
    } catch (err) {
      console.error(err)
      showToast(err && err.message ? err.message : String(err), 'error')
    }
  }

  async function openSvgViaDialog () {
    if (!api) return
    try {
      const result = await api.openSvgDialog()
      if (!result || result.canceled) return
      if (result.error) {
        showToast('Could not open file: ' + result.error, 'error')
        return
      }
      loadSvgContent(result.content, result.fileName)
    } catch (err) {
      showToast('Could not open file: ' + (err && err.message ? err.message : String(err)), 'error')
    }
  }

  async function saveGcode () {
    const state = converter.getState()
    if (!state.gcode) {
      showToast('Load an SVG that contains paths first.', 'error')
      return
    }
    if (!api) return
    try {
      const result = await api.saveGcode({
        content: state.gcode,
        defaultName: converter.defaultGcodeFileName()
      })
      if (!result || result.canceled) return
      if (result.error) {
        showToast('Could not save G-code: ' + result.error, 'error')
      } else {
        showToast('Saved G-code to ' + result.filePath, 'success')
      }
    } catch (err) {
      showToast('Could not save G-code: ' + (err && err.message ? err.message : String(err)), 'error')
    }
  }

  async function exportSvg () {
    const state = converter.getState()
    if (!state.hasSource) {
      showToast('Load an SVG first.', 'error')
      return
    }
    if (!api) return
    try {
      const svg = converter.exportSvgText()
      if (!svg) {
        showToast('Could not generate SVG export.', 'error')
        return
      }
      const result = await api.saveSvg({
        content: svg,
        defaultName: converter.defaultSvgFileName()
      })
      if (!result || result.canceled) return
      if (result.error) {
        showToast('Could not export SVG: ' + result.error, 'error')
      } else {
        showToast('Exported SVG to ' + result.filePath, 'success')
      }
    } catch (err) {
      showToast('Could not export SVG: ' + (err && err.message ? err.message : String(err)), 'error')
    }
  }

  async function copyGcode () {
    const state = converter.getState()
    if (!state.gcode) {
      showToast('No G-code to copy.', 'error')
      return
    }
    try {
      if (api && api.copyText) {
        await api.copyText(state.gcode)
      } else {
        await navigator.clipboard.writeText(state.gcode)
      }
      showToast('G-code copied to clipboard.', 'success')
    } catch (err) {
      // Fallback for environments where clipboard access is restricted.
      try {
        els.gcodeText.focus()
        els.gcodeText.select()
        document.execCommand('copy')
        showToast('G-code copied to clipboard.', 'success')
      } catch (err2) {
        showToast('Could not copy G-code: ' + (err2 && err2.message ? err2.message : String(err2)), 'error')
      }
    }
  }

  function resetSettings () {
    const defaults = converter.resetSettings()
    setInputValues(defaults)
    scheduleSettingsSave(defaults)
    showToast('Settings reset to defaults.')
  }

  function bindControls () {
    els.btnOpen.addEventListener('click', openSvgViaDialog)
    els.btnOpenEmpty.addEventListener('click', openSvgViaDialog)
    els.dropZone.addEventListener('click', openSvgViaDialog)
    els.btnSaveGcode.addEventListener('click', saveGcode)
    els.btnSaveSmall.addEventListener('click', saveGcode)
    els.btnExportSvg.addEventListener('click', exportSvg)
    els.btnCopy.addEventListener('click', copyGcode)
    els.btnCopySmall.addEventListener('click', copyGcode)
    els.btnReset.addEventListener('click', resetSettings)
    els.btnFit.addEventListener('click', function () { converter.fitToView() })
    els.btnZoomIn.addEventListener('click', function () { converter.zoomIn() })
    els.btnZoomOut.addEventListener('click', function () { converter.zoomOut() })

    const inputs = document.querySelectorAll('[data-setting]')
    inputs.forEach(function (input) {
      if (input.type === 'checkbox') {
        input.addEventListener('change', function () { applyPartialFromInput(input, false) })
      } else {
        input.addEventListener('input', function () { applyPartialFromInput(input, false) })
        input.addEventListener('change', function () { applyPartialFromInput(input, true) })
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            applyPartialFromInput(input, true)
            input.blur()
          }
        })
      }
    })

    // Drag & drop
    window.addEventListener('dragenter', function (e) {
      e.preventDefault()
      dragDepth++
      els.dropOverlay.classList.add('visible')
    })
    window.addEventListener('dragover', function (e) {
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    })
    window.addEventListener('dragleave', function (e) {
      e.preventDefault()
      dragDepth = Math.max(0, dragDepth - 1)
      if (dragDepth === 0) els.dropOverlay.classList.remove('visible')
    })
    window.addEventListener('drop', function (e) {
      e.preventDefault()
      dragDepth = 0
      els.dropOverlay.classList.remove('visible')
      const files = e.dataTransfer && e.dataTransfer.files
      if (!files || !files.length) return
      let svgFile = null
      for (let i = 0; i < files.length; i++) {
        if (/\.svg$/i.test(files[i].name) || files[i].type === 'image/svg+xml') {
          svgFile = files[i]
          break
        }
      }
      if (!svgFile) {
        showToast('Please drop an SVG file.', 'error')
        return
      }
      const reader = new FileReader()
      reader.onload = function () {
        loadSvgContent(String(reader.result), svgFile.name)
      }
      reader.onerror = function () {
        showToast('Could not read the dropped file.', 'error')
      }
      reader.readAsText(svgFile)
    })

    // Resize canvas with the window
    maps.resizeObserver = new ResizeObserver(function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = null
        converter.resize()
      })
    })
    maps.resizeObserver.observe(els.canvasArea)
  }

  const maps = { resizeObserver: null }

  function bindMenuAndIpc () {
    if (!api) return
    api.onMenuAction(function (action) {
      switch (action) {
        case 'open-svg': openSvgViaDialog(); break
        case 'save-gcode': saveGcode(); break
        case 'export-svg': exportSvg(); break
        case 'fit-view': converter.fitToView(); break
        case 'reset-settings': resetSettings(); break
      }
    })
    api.onFileOpen(function (data) {
      if (data && data.content) loadSvgContent(data.content, data.fileName)
    })
  }

  function start () {
    cacheElements()
    bindMenuAndIpc()

    const stored = loadStoredSettings()
    const initialSettings = converter.applySettings ? Object.assign({}, converter.DEFAULT_SETTINGS, stored) : converter.DEFAULT_SETTINGS
    setInputValues(initialSettings)

    converter.init({
      canvas: els.canvas,
      board: els.canvasArea,
      onChange: function (state) {
        updateUiFromState(state)
      }
    })

    const applied = converter.applySettings(initialSettings)
    setInputValues(applied)
    updateUiFromState(converter.getState())
    bindControls()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start)
  } else {
    start()
  }
})()
