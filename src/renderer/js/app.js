/* global DragKnifeConverter, CutSimulator3D */
(function () {
  'use strict'

  const converter = window.DragKnifeConverter
  const sim = window.CutSimulator3D || null
  const api = window.api

  const STORAGE_KEY = 'drag-knife-calculator.settings.v1'
  const PROFILES_KEY = 'drag-knife-calculator.profiles.v1'
  const UI_STORAGE_KEY = 'drag-knife-calculator.ui.v1'
  const PROFILE_KEYS = ['knife_size', 'blade_width', 'blade_length', 'rot_depth']
  const GCODE_PANE_MIN_HEIGHT = 100
  const GCODE_PANE_MAX_HEIGHT = 560
  const GCODE_PANE_DEFAULT_HEIGHT = 236
  const GCODE_PANE_MIN_PREVIEW_HEIGHT = 248

  const BUILTIN_PROFILES = [
    {
      id: 'builtin-fine',
      name: 'Fine Detail — 0.25 mm',
      badge: 'Fine Detail',
      builtin: true,
      settings: { knife_size: 0.25, blade_width: 0.4, blade_length: 18, rot_depth: 0.3 }
    },
    {
      id: 'builtin-standard',
      name: 'Standard — 0.35 mm',
      badge: 'Standard',
      builtin: true,
      settings: { knife_size: 0.35, blade_width: 0.6, blade_length: 24, rot_depth: 0.4 }
    },
    {
      id: 'builtin-deep',
      name: 'Deep Cut — 0.50 mm',
      badge: 'Deep Cut',
      builtin: true,
      settings: { knife_size: 0.5, blade_width: 0.8, blade_length: 30, rot_depth: 0.42 }
    },
    {
      id: 'builtin-heavy',
      name: 'Heavy Duty — 0.80 mm',
      badge: 'Heavy Duty',
      builtin: true,
      settings: { knife_size: 0.8, blade_width: 1.1, blade_length: 36, rot_depth: 0.45 }
    }
  ]

  const $ = (id) => document.getElementById(id)

  let toastTimer = null
  let settingsSaveTimer = null
  let resizeRaf = null
  let dragDepth = 0
  let pendingInput = null
  let pendingInputTimer = null
  let entryDrag = null
  let entryDragRaf = 0
  let optimizerDialogReturnFocus = null
  let gcodePaneHeightTarget = GCODE_PANE_DEFAULT_HEIGHT
  let gcodePaneHeight = GCODE_PANE_DEFAULT_HEIGHT
  let layoutStyleSheet = null
  let layoutStyleSheetChecked = false

  // Profiles
  let customProfiles = []
  let selectedProfileId = 'builtin-standard'
  let selectedPathId = null

  // Views / simulator
  let currentView = '2d'
  let simInitialized = false
  let simDirty = true
  let simTimer = null
  let latestState = null
  let currentSvgFilePath = null

  const els = {}
  const maps = { resizeObserver: null }

  function cacheElements () {
    ;[
      'btnOpen', 'btnOpenEmpty', 'btnExportSvg', 'btnSaveSvg', 'btnSaveGcode', 'btnCopy',
      'btnCopySmall', 'btnSaveSmall', 'btnReset', 'btnFit', 'btnZoomIn', 'btnZoomOut',
      'dropZone', 'dropZoneLabel', 'dropOverlay', 'emptyState', 'canvasArea', 'canvas',
      'contentArea', 'gcodeResizer',
      'gcodeText', 'toast', 'fileBadge', 'materialDims', 'statPaths', 'statLines',
      'statLength', 'statTime',
      'knifeProfile', 'profileStatus', 'profileSummary', 'btnSaveProfile',
      'btnRevertProfile', 'btnDeleteProfile', 'btnCalibSvg', 'calibDetails',
      'calibRadius', 'btnApplyCalib',
      'show_order', 'orderBadge', 'btnOptimizeOrder', 'orderList', 'orderSummary',
      'orderOptimizeModal', 'orderOptimizeDialog', 'btnOrderOptimizeClose',
      'btnOrderOptimizeCancel', 'btnOrderOptimizeApply',
      'btnToggleOrder', 'overcutBadge', 'overcut_mode', 'overcut_distance',
      'leadin_mode', 'leadin_distance', 'show_fills', 'alignBadge',
      'selectedPathPanel', 'selectedPathName', 'btnClearSelectedPath',
      'path_direction',
      'entrySlideRow', 'path_entry_offset', 'path_entry_offset_value', 'btnClearEntryOffset',
      'path_leadout_type', 'path_leadout_length',
      'path_leadin_type', 'path_leadin_length', 'selectedPathHint',
      'tab2d', 'tab3d', 'view2d', 'view3d', 'viewInfo', 'threeArea'
    ].forEach(function (id) { els[id] = $(id) })
  }

  // ---------------------------------------------------------------------
  // Settings persistence
  // ---------------------------------------------------------------------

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
    } else if (input.tagName === 'SELECT') {
      partial[key] = input.value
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
    syncOrderVisibilityControls(applied)
    syncOvercutUi(applied)
    syncAlignUi(applied)
    updateProfileUi(applied)
    scheduleSettingsSave(applied)
  }

  function cancelPendingInput () {
    if (pendingInputTimer) window.clearTimeout(pendingInputTimer)
    pendingInputTimer = null
    pendingInput = null
  }

  // Typing in a numeric field should not trigger a full Paper.js rebuild on
  // every keystroke. Apply after a short pause; commit immediately on blur or
  // Enter.
  function schedulePartialFromInput (input) {
    pendingInput = input
    if (pendingInputTimer) window.clearTimeout(pendingInputTimer)
    pendingInputTimer = window.setTimeout(function () {
      pendingInputTimer = null
      const target = pendingInput
      pendingInput = null
      if (target) applyPartialFromInput(target, false)
    }, 180)
  }

  function scheduleSettingsSave (settings) {
    if (settingsSaveTimer) window.clearTimeout(settingsSaveTimer)
    settingsSaveTimer = window.setTimeout(function () {
      saveStoredSettings(settings)
    }, 150)
  }

  function loadUiPreferences () {
    try {
      const raw = window.localStorage.getItem(UI_STORAGE_KEY)
      if (!raw) return {}
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch (err) {
      return {}
    }
  }

  function saveUiPreferences () {
    try {
      window.localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({
        gcodePaneHeight: gcodePaneHeightTarget
      }))
    } catch (err) {
      // Ignore storage failures.
    }
  }

  function getLayoutStyleSheet () {
    if (layoutStyleSheet || layoutStyleSheetChecked) return layoutStyleSheet
    layoutStyleSheetChecked = true
    try {
      if (typeof CSSStyleSheet !== 'function' || !document.adoptedStyleSheets) return null
      layoutStyleSheet = new CSSStyleSheet()
      document.adoptedStyleSheets = document.adoptedStyleSheets.concat(layoutStyleSheet)
    } catch (err) {
      layoutStyleSheet = null
    }
    return layoutStyleSheet
  }

  function gcodePaneMaxHeight () {
    const contentHeight = els.contentArea ? els.contentArea.clientHeight : 0
    if (!(contentHeight > 0)) return GCODE_PANE_MAX_HEIGHT
    const available = Math.floor(contentHeight - GCODE_PANE_MIN_PREVIEW_HEIGHT)
    return Math.max(GCODE_PANE_MIN_HEIGHT, Math.min(GCODE_PANE_MAX_HEIGHT, available))
  }

  function applyGcodePaneHeight (nextHeight, persist) {
    if (nextHeight !== undefined && nextHeight !== null) {
      const value = Number(nextHeight)
      if (Number.isFinite(value)) {
        gcodePaneHeightTarget = Math.max(GCODE_PANE_MIN_HEIGHT,
          Math.min(GCODE_PANE_MAX_HEIGHT, Math.round(value)))
      }
    }
    const max = gcodePaneMaxHeight()
    const applied = Math.max(GCODE_PANE_MIN_HEIGHT, Math.min(max, gcodePaneHeightTarget))
    gcodePaneHeight = applied
    const sheet = getLayoutStyleSheet()
    if (sheet) sheet.replaceSync(':root{--gcode-pane-height:' + applied + 'px}')
    if (els.gcodeResizer) {
      els.gcodeResizer.setAttribute('aria-valuemin', String(GCODE_PANE_MIN_HEIGHT))
      els.gcodeResizer.setAttribute('aria-valuemax', String(max))
      els.gcodeResizer.setAttribute('aria-valuenow', String(applied))
      els.gcodeResizer.setAttribute('aria-valuetext', applied + ' pixels')
    }
    if (persist) saveUiPreferences()
  }

  // ---------------------------------------------------------------------
  // Knife profiles
  // ---------------------------------------------------------------------

  function loadProfiles () {
    try {
      const raw = window.localStorage.getItem(PROFILES_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.custom)) {
          customProfiles = parsed.custom.filter(function (p) {
            return p && typeof p.id === 'string' && typeof p.name === 'string' &&
              p.settings && typeof p.settings === 'object'
          }).map(function (p) {
            const clean = {}
            PROFILE_KEYS.forEach(function (k) {
              if (Number.isFinite(Number(p.settings[k]))) clean[k] = Number(p.settings[k])
            })
            return { id: p.id, name: p.name, builtin: false, settings: clean }
          })
        }
        if (typeof parsed.selectedId === 'string') selectedProfileId = parsed.selectedId
      }
    } catch (err) {
      customProfiles = []
    }
    if (!getProfileById(selectedProfileId)) selectedProfileId = 'builtin-standard'
  }

  function persistProfiles () {
    try {
      window.localStorage.setItem(PROFILES_KEY, JSON.stringify({
        selectedId: selectedProfileId,
        custom: customProfiles.map(function (p) {
          return { id: p.id, name: p.name, settings: p.settings }
        })
      }))
    } catch (err) {
      // Ignore storage failures.
    }
  }

  function getAllProfiles () {
    return BUILTIN_PROFILES.concat(customProfiles)
  }

  function getProfileById (id) {
    const all = getAllProfiles()
    for (let i = 0; i < all.length; i++) {
      if (all[i].id === id) return all[i]
    }
    return null
  }

  function renderProfileSelect () {
    const select = els.knifeProfile
    if (!select) return
    while (select.firstChild) select.removeChild(select.firstChild)

    function addGroup (label, list) {
      if (!list.length) return
      const group = document.createElement('optgroup')
      group.label = label
      list.forEach(function (p) {
        const opt = document.createElement('option')
        opt.value = p.id
        opt.textContent = p.name
        group.appendChild(opt)
      })
      select.appendChild(group)
    }

    addGroup('Built-in profiles', BUILTIN_PROFILES)
    addGroup('Custom profiles', customProfiles)
    select.value = selectedProfileId
    if (select.value !== selectedProfileId) {
      selectedProfileId = 'builtin-standard'
      select.value = selectedProfileId
    }
  }

  function updateProfileUi (settings) {
    const s = settings || converter.getSettings()
    const profile = getProfileById(selectedProfileId) || BUILTIN_PROFILES[1]
    let modified = false
    if (profile) {
      for (let i = 0; i < PROFILE_KEYS.length; i++) {
        const key = PROFILE_KEYS[i]
        const storedVal = Number(profile.settings[key])
        if (!Number.isFinite(storedVal)) continue
        if (Math.abs(Number(s[key]) - storedVal) > 1e-6) {
          modified = true
          break
        }
      }
    }

    if (els.profileStatus) {
      const base = profile ? (profile.builtin ? profile.badge : 'Custom') : 'Standard'
      els.profileStatus.textContent = base + (modified ? ' · modified' : '')
      els.profileStatus.classList.toggle('modified', modified)
      els.profileStatus.title = profile ? profile.name : ''
    }
    if (els.profileSummary) {
      els.profileSummary.textContent =
        'Offset ' + Number(s.knife_size).toFixed(2) + ' mm · blade ' +
        Number(s.blade_width).toFixed(2) + '×' + Number(s.blade_length).toFixed(1) +
        ' mm · swivel ' + Number(s.rot_depth).toFixed(2) + ' mm'
    }
    if (els.btnDeleteProfile) {
      els.btnDeleteProfile.disabled = !profile || !!profile.builtin
    }
    if (els.btnRevertProfile) {
      els.btnRevertProfile.disabled = !modified
    }
    if (els.btnSaveProfile) {
      els.btnSaveProfile.title = profile && profile.builtin
        ? 'Save the current knife parameters as a new custom profile'
        : 'Save the current knife parameters to this profile'
    }
  }

  function applyProfile (id, announce) {
    const profile = getProfileById(id)
    if (!profile) return null
    cancelPendingInput()
    selectedProfileId = id
    persistProfiles()
    const applied = converter.applySettings(Object.assign({}, profile.settings))
    setInputValues(applied)
    updateProfileUi(applied)
    scheduleSettingsSave(applied)
    renderProfileSelect()
    if (announce) showToast('Applied profile "' + profile.name + '".')
    return applied
  }

  function saveProfile () {
    const s = converter.getSettings()
    const snapshot = {}
    PROFILE_KEYS.forEach(function (key) { snapshot[key] = s[key] })
    const current = getProfileById(selectedProfileId)

    if (current && !current.builtin) {
      current.settings = snapshot
      persistProfiles()
      updateProfileUi(s)
      showToast('Saved profile "' + current.name + '".', 'success')
      return
    }

    const baseName = (current ? current.badge : 'Custom') + ' (custom)'
    const existingNames = {}
    getAllProfiles().forEach(function (p) { existingNames[p.name] = true })
    let name = baseName
    let n = 2
    while (existingNames[name]) {
      name = baseName + ' ' + n
      n++
    }
    const id = 'custom-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36)
    customProfiles.push({ id: id, name: name, builtin: false, settings: snapshot })
    selectedProfileId = id
    persistProfiles()
    renderProfileSelect()
    updateProfileUi(s)
    showToast('Created custom profile "' + name + '".', 'success')
  }

  function revertProfile () {
    const profile = getProfileById(selectedProfileId)
    if (!profile) return
    cancelPendingInput()
    const applied = converter.applySettings(Object.assign({}, profile.settings))
    setInputValues(applied)
    updateProfileUi(applied)
    scheduleSettingsSave(applied)
    showToast('Reverted to profile "' + profile.name + '".')
  }

  function deleteProfile () {
    const current = getProfileById(selectedProfileId)
    if (!current || current.builtin) return
    customProfiles = customProfiles.filter(function (p) { return p.id !== current.id })
    selectedProfileId = 'builtin-standard'
    persistProfiles()
    applyProfile('builtin-standard', false)
    showToast('Deleted profile "' + current.name + '".')
  }

  // ---------------------------------------------------------------------
  // Calibration pattern & helper
  // ---------------------------------------------------------------------

  function buildCalibrationSvg () {
    const W = 120
    const H = 120

    // 5-point star centred at (94, 100).
    const cx = 94
    const cy = 100
    const outer = 10.5
    const inner = 4.6
    const star = []
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outer : inner
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      star.push((cx + r * Math.cos(a)).toFixed(3) + ' ' + (cy + r * Math.sin(a)).toFixed(3))
    }

    let svg = '<?xml version="1.0" encoding="UTF-8"?>\n'
    svg += '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + 'mm" height="' + H + 'mm" viewBox="0 0 ' + W + ' ' + H + '">\n'
    svg += '  <rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none" stroke="#94a3b8" stroke-width="0.2"/>\n'
    svg += '  <g fill="none" stroke="#000000" stroke-width="0.25">\n'
    // 60 mm calibration square: measure the rounded corner radius after cutting.
    svg += '    <path d="M 30 20 L 90 20 L 90 80 L 30 80 Z"/>\n'
    // Circle (no sharp corners) to check contour tracking and cut depth.
    svg += '    <path d="M 72 50 A 12 12 0 1 1 48 50 A 12 12 0 1 1 72 50 Z"/>\n'
    // 45-degree diamond (90-degree corners at a different orientation).
    svg += '    <path d="M 60 85 L 72 97 L 60 109 L 48 97 Z"/>\n'
    // Sharp 36-degree points to check the angle threshold.
    svg += '    <path d="M ' + star.join(' L ') + ' Z"/>\n'
    svg += '  </g>\n'
    svg += '</svg>\n'
    return svg
  }

  function loadCalibrationPattern () {
    try {
      converter.loadSvgText(buildCalibrationSvg(), 'DragKnife-Calibration-120mm.svg')
      switchView('2d')
      showToast('Calibration pattern loaded (120 mm sheet, 60 mm square).', 'success')
    } catch (err) {
      showToast(err && err.message ? err.message : String(err), 'error')
    }
  }

  function applyCalibrationRadius () {
    if (!els.calibRadius) return
    const value = parseFloat(els.calibRadius.value)
    if (!Number.isFinite(value) || value <= 0) {
      showToast('Enter a measured radius greater than 0 mm.', 'error')
      return
    }
    cancelPendingInput()
    const applied = converter.applySettings({ knife_size: value })
    setInputValues(applied)
    updateProfileUi(applied)
    scheduleSettingsSave(applied)
    showToast('Knife offset set to ' + Number(applied.knife_size).toFixed(3) + ' mm.', 'success')
  }

  // ---------------------------------------------------------------------
  // UI helpers
  // ---------------------------------------------------------------------

  function showToast (message, type) {
    const toast = els.toast
    if (!toast) return
    toast.textContent = message
    toast.className = 'toast visible' + (type ? ' ' + type : '')
    if (toastTimer) window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('visible')
    }, type === 'warning' ? 7000 : 3200)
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

  function syncOrderVisibilityControls (settings) {
    const s = settings || converter.getSettings()
    const on = !!s.show_order
    if (els.btnToggleOrder) {
      els.btnToggleOrder.classList.toggle('active', on)
      els.btnToggleOrder.setAttribute('aria-pressed', String(on))
      els.btnToggleOrder.title = on
        ? 'Hide cut order numbers in the preview'
        : 'Show cut order numbers in the preview'
    }
    if (els.show_order) els.show_order.checked = on
  }

  function toggleOrderNumbers () {
    const current = converter.getSettings()
    const applied = converter.applySettings({ show_order: !current.show_order })
    syncOrderVisibilityControls(applied)
    scheduleSettingsSave(applied)
  }

  function syncOvercutUi (settings) {
    const s = settings || converter.getSettings()
    const outMode = s.overcut_mode || 'none'
    const inMode = s.leadin_mode || 'none'
    if (els.overcutBadge) {
      const parts = []
      if (outMode !== 'none') parts.push('Out: ' + (LEAD_OUT_LABELS[outMode] || outMode))
      if (inMode !== 'none') parts.push('In: ' + (LEAD_OUT_LABELS[inMode] || inMode))
      els.overcutBadge.textContent = parts.length ? parts.join(' · ') : 'None'
      els.overcutBadge.classList.toggle('active', parts.length > 0)
    }
    if (els.path_leadout_length && Number.isFinite(Number(s.overcut_distance))) {
      els.path_leadout_length.placeholder = String(s.overcut_distance)
    }
    if (els.path_leadin_length && Number.isFinite(Number(s.leadin_distance))) {
      els.path_leadin_length.placeholder = String(s.leadin_distance)
    }
  }

  const LEAD_OUT_LABELS = {
    none: 'None',
    line: 'On line',
    extend: 'Extend'
  }

  function syncAlignUi (settings) {
    const s = settings || converter.getSettings()
    const on = !!s.initial_align_enabled
    if (els.alignBadge) {
      els.alignBadge.textContent = on ? 'On' : 'Off'
      els.alignBadge.classList.toggle('active', on)
    }
  }

  function scrollToPathDetails () {
    const section = els.selectedPathPanel && els.selectedPathPanel.closest('section')
    if (section) section.scrollIntoView({ block: 'nearest' })
  }

  function selectPath (id, revealDetails) {
    selectedPathId = id || null
    syncSelectedPathUi(latestState)
    if (revealDetails && selectedPathId) scrollToPathDetails()
  }

  function clearSelectedPath () {
    selectedPathId = null
    syncSelectedPathUi(latestState)
  }

  function syncSelectedPathUi (state) {
    const order = (state && state.order) || []
    if (selectedPathId && !order.some(function (i) { return i.id === selectedPathId })) {
      selectedPathId = null
    }
    document.querySelectorAll('#orderList .order-item').forEach(function (row) {
      row.classList.toggle('selected', row.dataset.pathId === selectedPathId)
    })
    document.querySelectorAll('.order-label').forEach(function (label) {
      label.classList.toggle('selected', label.dataset.pathId === selectedPathId)
    })
    const item = order.find(function (i) { return i.id === selectedPathId }) || null
    const settings = (state && state.settings) || converter.getSettings()
    if (els.selectedPathName) els.selectedPathName.textContent = item ? item.label : 'None'
    if (els.btnClearSelectedPath) els.btnClearSelectedPath.disabled = !item
    if (els.path_direction) {
      els.path_direction.disabled = !item
      let directionValue = 'auto'
      if (item) {
        if (item.directionOverride === true) directionValue = 'reversed'
        else if (item.directionOverride === false) directionValue = 'normal'
      }
      els.path_direction.value = directionValue
    }

    if (els.path_leadout_type) {
      els.path_leadout_type.disabled = !item
      for (let i = 0; i < els.path_leadout_type.options.length; i++) {
        const opt = els.path_leadout_type.options[i]
        opt.disabled = !!item && !item.closed && opt.value === 'line'
      }
      els.path_leadout_type.value = item ? (item.leadOutOverrideType || '') : ''
    }
    if (els.path_leadout_length) {
      els.path_leadout_length.disabled = !item
      els.path_leadout_length.value = item && item.leadOutOverrideLength !== null &&
        item.leadOutOverrideLength !== undefined
        ? String(item.leadOutOverrideLength)
        : ''
      els.path_leadout_length.placeholder = String(settings.overcut_distance)
    }
    if (els.path_leadin_type) {
      els.path_leadin_type.disabled = !item
      for (let i = 0; i < els.path_leadin_type.options.length; i++) {
        const opt = els.path_leadin_type.options[i]
        opt.disabled = !!item && !item.closed && opt.value === 'line'
      }
      els.path_leadin_type.value = item ? (item.leadInOverrideType || '') : ''
    }
    if (els.path_leadin_length) {
      els.path_leadin_length.disabled = !item
      els.path_leadin_length.value = item && item.leadInOverrideLength !== null &&
        item.leadInOverrideLength !== undefined
        ? String(item.leadInOverrideLength)
        : ''
      els.path_leadin_length.placeholder = String(settings.leadin_distance)
    }
    if (els.entrySlideRow) {
      const closed = !!(item && item.closed)
      els.entrySlideRow.classList.toggle('hidden', !closed)
    }
    if (els.path_entry_offset) {
      const closed = !!(item && item.closed)
      els.path_entry_offset.disabled = !closed
      const len = item ? Math.max(Number(item.length) || 0, 0) : 0
      els.path_entry_offset.max = String(len > 0 ? len : 1)
      let value = 0
      if (item) {
        value = item.entryOffsetOverride !== null && item.entryOffsetOverride !== undefined
          ? Number(item.entryOffsetOverride)
          : (Number(item.entryArc) || 0)
        if (Number.isFinite(len) && len > 0) value = ((value % len) + len) % len
      }
      els.path_entry_offset.value = String(value)
      if (els.path_entry_offset_value) {
        els.path_entry_offset_value.textContent = value.toFixed(1) + ' mm'
      }
      if (els.btnClearEntryOffset) {
        els.btnClearEntryOffset.disabled = !closed || item.entryOffsetOverride === null ||
          item.entryOffsetOverride === undefined
      }
    }
    if (els.selectedPathHint) {
      if (!item) {
        els.selectedPathHint.textContent = ''
      } else {
        const parts = []
        if (item.leadInType && item.leadInType !== 'none') {
          parts.push('lead-in ' + (LEAD_OUT_LABELS[item.leadInType] || item.leadInType) +
            ' · ' + formatLength(item.leadInLength || 0))
        }
        if (item.leadOutType && item.leadOutType !== 'none') {
          parts.push('lead-out ' + (LEAD_OUT_LABELS[item.leadOutType] || item.leadOutType) +
            ' · ' + formatLength(item.leadOutLength || 0))
        }
        const eff = parts.length ? parts.join(' · ') : 'None'
        els.selectedPathHint.textContent = item.label + ' effective: ' + eff
      }
    }
  }

  function applySelectedPathLength () {
    if (!selectedPathId || !els.path_leadout_length) return
    const raw = els.path_leadout_length.value.trim()
    if (raw === '') {
      converter.setPathLeadOut(selectedPathId, { length: null })
      return
    }
    const value = parseFloat(raw)
    if (!Number.isFinite(value) || value < 0) {
      syncSelectedPathUi(latestState)
      return
    }
    converter.setPathLeadOut(selectedPathId, { length: value })
  }

  function applySelectedPathLeadInLength () {
    if (!selectedPathId || !els.path_leadin_length) return
    const raw = els.path_leadin_length.value.trim()
    if (raw === '') {
      converter.setPathLeadIn(selectedPathId, { length: null })
      return
    }
    const value = parseFloat(raw)
    if (!Number.isFinite(value) || value < 0) {
      syncSelectedPathUi(latestState)
      return
    }
    converter.setPathLeadIn(selectedPathId, { length: value })
  }

  function finishEntryDrag () {
    entryDrag = null
    document.body.classList.remove('sliding-entry')
    window.removeEventListener('pointermove', onEntryDragMove)
    window.removeEventListener('pointerup', finishEntryDrag)
    window.removeEventListener('pointercancel', finishEntryDrag)
  }

  function onEntryDragMove (e) {
    if (!entryDrag) return
    entryDrag.x = e.clientX
    entryDrag.y = e.clientY
    if (entryDragRaf) return
    entryDragRaf = window.requestAnimationFrame(function () {
      entryDragRaf = 0
      if (!entryDrag) return
      converter.slideEntryAtScreenPoint(entryDrag.id, entryDrag.x, entryDrag.y)
    })
  }

  function getOptimizerInputs () {
    return document.querySelectorAll('[data-opt-setting]')
  }

  function syncOptimizerDialog (settings) {
    const s = settings || converter.getSettings()
    getOptimizerInputs().forEach(function (input) {
      const key = input.getAttribute('data-opt-setting')
      if (!key) return
      input.checked = !!s[key]
    })
  }

  function readOptimizerOptions () {
    const options = {}
    getOptimizerInputs().forEach(function (input) {
      const key = input.getAttribute('data-opt-setting')
      if (key) options[key] = !!input.checked
    })
    return options
  }

  function openOptimizerDialog () {
    const state = converter.getState()
    if (!state.hasSource) {
      showToast('Load an SVG first.', 'error')
      return
    }
    syncOptimizerDialog(state.settings)
    optimizerDialogReturnFocus = document.activeElement
    els.orderOptimizeModal.classList.remove('hidden')
    if (els.orderOptimizeDialog) els.orderOptimizeDialog.focus()
  }

  function closeOptimizerDialog (restoreFocus) {
    if (!els.orderOptimizeModal) return
    els.orderOptimizeModal.classList.add('hidden')
    if (restoreFocus && optimizerDialogReturnFocus &&
        document.contains(optimizerDialogReturnFocus) &&
        typeof optimizerDialogReturnFocus.focus === 'function') {
      optimizerDialogReturnFocus.focus()
    }
    optimizerDialogReturnFocus = null
  }

  function applyOptimizerDialog () {
    const before = converter.getState()
    if (!before.hasSource) {
      closeOptimizerDialog(true)
      showToast('Load an SVG first.', 'error')
      return
    }
    const after = converter.optimizeOrder(readOptimizerOptions())
    scheduleSettingsSave(after.settings)
    closeOptimizerDialog(true)
    const beforeTravel = (before.stats && before.stats.travelDistance) || 0
    const afterTravel = (after.stats && after.stats.travelDistance) || 0
    showToast(
      'Cut order optimized — rapid travel ' + formatLength(beforeTravel) + ' → ' + formatLength(afterTravel) + '.',
      'success'
    )
  }

  function trapOptimizerDialogFocus (e) {
    if (!els.orderOptimizeDialog) return
    const focusable = els.orderOptimizeDialog.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === els.orderOptimizeDialog)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  function renderOrderList (state) {
    const list = els.orderList
    if (!list) return
    const order = state.order || []
    const hasSource = !!state.hasSource && order.length > 0
    const prevScroll = list.scrollTop
    while (list.firstChild) list.removeChild(list.firstChild)

    if (els.orderBadge) els.orderBadge.textContent = hasSource ? (state.orderLabel || 'Auto') : 'Auto'

    if (!hasSource) {
      const empty = document.createElement('div')
      empty.className = 'order-empty'
      empty.textContent = 'Load an SVG to reorder paths.'
      list.appendChild(empty)
      if (els.orderSummary) els.orderSummary.textContent = 'Load an SVG to set the cut order.'
    } else {
      order.forEach(function (item, idx) {
        const row = document.createElement('div')
        row.className = 'order-item' + (item.isBorder ? ' border' : '')
        row.setAttribute('role', 'listitem')
        row.dataset.pathId = item.id
        row.title = item.label + ' · ' + (item.closed ? 'closed contour' : 'open path') +
          ' · ' + Number(item.length || 0).toFixed(1) + ' mm' +
          ' · lead-in: ' + (LEAD_OUT_LABELS[item.leadInType] || 'None') +
          ' · lead-out: ' + (LEAD_OUT_LABELS[item.leadOutType] || 'None') +
          ' · entry X ' + item.entry.x.toFixed(2) + ' Y ' + item.entry.y.toFixed(2) +
          ' · click to edit lead-in/lead-out'

        const num = document.createElement('span')
        num.className = 'order-num'
        num.textContent = String(item.index)

        const name = document.createElement('span')
        name.className = 'order-name'
        name.textContent = item.label

        const actions = document.createElement('span')
        actions.className = 'order-item-actions'

        const up = document.createElement('button')
        up.type = 'button'
        up.className = 'order-move-btn'
        up.textContent = '▲'
        up.title = 'Move earlier'
        up.disabled = idx === 0
        up.addEventListener('click', function (e) {
          e.stopPropagation()
          converter.movePath(item.id, -1)
        })

        const down = document.createElement('button')
        down.type = 'button'
        down.className = 'order-move-btn'
        down.textContent = '▼'
        down.title = 'Move later'
        down.disabled = idx === order.length - 1
        down.addEventListener('click', function (e) {
          e.stopPropagation()
          converter.movePath(item.id, 1)
        })

        actions.appendChild(up)
        actions.appendChild(down)
        row.appendChild(num)
        row.appendChild(name)
        if (item.leadOutType && item.leadOutType !== 'none') {
          const leadTag = document.createElement('span')
          leadTag.className = 'order-lead-tag ' + item.leadOutType
          leadTag.textContent = LEAD_OUT_LABELS[item.leadOutType] || item.leadOutType
          leadTag.title = 'Lead-out: ' + (LEAD_OUT_LABELS[item.leadOutType] || item.leadOutType) +
            ' · ' + formatLength(item.leadOutLength || 0)
          row.appendChild(leadTag)
        }
        row.appendChild(actions)
        row.addEventListener('click', function () {
          selectPath(item.id)
        })
        list.appendChild(row)
      })
      list.scrollTop = prevScroll
      if (els.orderSummary) {
        els.orderSummary.textContent =
          'Rapid travel ' + formatLength(state.stats && state.stats.travelDistance || 0) +
          ' · run Optimize Order to reorder paths and entry points.'
      }
    }

    if (els.btnOptimizeOrder) els.btnOptimizeOrder.disabled = !hasSource
  }

  function updateUiFromState (state) {
    latestState = state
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
    els.btnSaveSvg.classList.toggle('hidden', !(state.projectRestored || currentSvgFilePath))
    els.btnSaveSvg.disabled = !hasSource
    els.btnSaveGcode.disabled = !hasGcode
    els.btnSaveSmall.disabled = !hasGcode
    els.btnCopy.disabled = !hasGcode
    els.btnCopySmall.disabled = !hasGcode
    els.btnFit.disabled = !hasSource
    els.btnZoomIn.disabled = !hasSource
    els.btnZoomOut.disabled = !hasSource

    updateProfileUi(state.settings)
    syncOrderVisibilityControls(state.settings)
    syncOvercutUi(state.settings)
    syncAlignUi(state.settings)
    renderOrderList(state)
    syncSelectedPathUi(state)
    simDirty = true
    if (currentView === '3d') scheduleSimModelUpdate()
  }

  // ---------------------------------------------------------------------
  // 3D simulator integration
  // ---------------------------------------------------------------------

  function scheduleSimModelUpdate () {
    if (simTimer) window.clearTimeout(simTimer)
    simTimer = window.setTimeout(function () {
      simTimer = null
      updateSimModel()
    }, 80)
  }

  function updateSimModel () {
    if (!sim) return
    const state = latestState || converter.getState()
    sim.setModel({
      gcode: state.gcode,
      stats: state.stats,
      settings: state.settings,
      referencePolylines: converter.getReferencePolylines(),
      solverPolylines: converter.getSolverPolylines(),
      leadOverlays: converter.getLeadOverlays()
    })
    simDirty = false
  }

  function switchView (mode) {
    if (mode !== '3d') mode = '2d'
    currentView = mode
    const is3d = mode === '3d'

    els.tab2d.classList.toggle('active', !is3d)
    els.tab3d.classList.toggle('active', is3d)
    els.tab2d.setAttribute('aria-selected', String(!is3d))
    els.tab3d.setAttribute('aria-selected', String(is3d))
    els.view2d.classList.toggle('hidden', is3d)
    els.view3d.classList.toggle('hidden', !is3d)
    const viewTip = is3d
      ? 'Drag: orbit · Middle-drag: orbit cutter · Right-drag / Shift: pan · Wheel: zoom to pointer'
      : 'Pan: drag · Zoom: wheel'
    els.viewInfo.setAttribute('aria-label', viewTip)

    if (is3d) {
      if (!sim) {
        showToast('3D simulator is unavailable.', 'error')
        return
      }
      if (!simInitialized) {
        simInitialized = sim.init()
        if (!simInitialized) {
          showToast('3D simulator could not start (WebGL unavailable).', 'error')
          return
        }
      }
      sim.setActive(true)
      if (simDirty) updateSimModel()
      window.requestAnimationFrame(function () {
        if (currentView === '3d') sim.resize()
      })
    } else {
      if (sim) sim.setActive(false)
      window.requestAnimationFrame(function () {
        if (currentView === '2d') converter.resize()
      })
    }
  }

  // ---------------------------------------------------------------------
  // File & export actions
  // ---------------------------------------------------------------------

  function loadSvgContent (svgText, name, filePath) {
    try {
      cancelPendingInput()
      selectedPathId = null
      converter.loadSvgText(svgText, name)
      const state = converter.getState()
      currentSvgFilePath = state.projectRestored && typeof filePath === 'string' ? filePath : null
      updateUiFromState(state)
      setInputValues(state.settings)
      syncOrderVisibilityControls(state.settings)
      syncOvercutUi(state.settings)
      syncAlignUi(state.settings)
      updateProfileUi(state.settings)
      scheduleSettingsSave(state.settings)
      if (state.warnings && state.warnings.length) {
        showToast('Loaded ' + (name || 'SVG') + '. Note: ' + state.warnings.join(' '), 'warning')
      } else if (state.projectRestored) {
        showToast('Loaded ' + (name || 'SVG') + ' with stored settings, cut order and lead-ins.', 'success')
      } else if (name) {
        showToast('Loaded ' + name, 'success')
      }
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
      loadSvgContent(result.content, result.fileName, result.filePath)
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
    await saveSvg(false)
  }

  async function saveSvg (useCurrentPath) {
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
      const payload = {
        content: svg,
        defaultName: converter.defaultSvgFileName()
      }
      let result
      if (useCurrentPath && currentSvgFilePath) {
        result = await api.overwriteSvg({ filePath: currentSvgFilePath, content: svg })
      } else {
        result = await api.saveSvg(payload)
      }
      if (!result || result.canceled) return
      if (result.error) {
        showToast('Could not export SVG: ' + result.error, 'error')
      } else {
        currentSvgFilePath = result.filePath
        updateUiFromState(converter.getState())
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
    cancelPendingInput()
    const defaults = converter.resetSettings()
    setInputValues(defaults)
    syncOrderVisibilityControls(defaults)
    syncOvercutUi(defaults)
    syncAlignUi(defaults)
    updateProfileUi(defaults)
    scheduleSettingsSave(defaults)
    showToast('Settings reset to defaults.')
  }

  // ---------------------------------------------------------------------
  // Event binding
  // ---------------------------------------------------------------------

  function bindInfoTips () {
    document.addEventListener('click', function (e) {
      const tip = e.target && e.target.closest ? e.target.closest('.info-tip') : null
      if (!tip) return
      e.preventDefault()
      e.stopPropagation()
    })
  }

  function bindGcodeResizer () {
    const resizer = els.gcodeResizer
    if (!resizer) return
    let drag = null

    function finishDrag (e, persist) {
      if (!drag) return
      if (e && e.pointerId !== undefined && resizer.releasePointerCapture) {
        try {
          resizer.releasePointerCapture(e.pointerId)
        } catch (err) {
          // Ignore capture release failures.
        }
      }
      resizer.classList.remove('dragging')
      document.body.classList.remove('gcode-resizing')
      drag = null
      if (persist) applyGcodePaneHeight(gcodePaneHeightTarget, true)
    }

    resizer.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return
      e.preventDefault()
      resizer.focus()
      drag = {
        pointerId: e.pointerId,
        startY: e.clientY,
        startHeight: gcodePaneHeight,
        lastHeight: gcodePaneHeight
      }
      try {
        resizer.setPointerCapture(e.pointerId)
      } catch (err) {
        // Ignore capture failures; pointer events still bubble to the window.
      }
      resizer.classList.add('dragging')
      document.body.classList.add('gcode-resizing')
    })

    resizer.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointerId) return
      const next = drag.startHeight + (drag.startY - e.clientY)
      if (next === drag.lastHeight) return
      drag.lastHeight = next
      applyGcodePaneHeight(next, false)
    })

    function stopDrag (e, persist) {
      if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.pointerId)) return
      finishDrag(e, persist)
    }
    resizer.addEventListener('pointerup', function (e) { stopDrag(e, true) })
    resizer.addEventListener('pointercancel', function (e) { stopDrag(e, true) })
    resizer.addEventListener('lostpointercapture', function (e) { stopDrag(e, true) })

    resizer.addEventListener('keydown', function (e) {
      if (e.key === 'Home') {
        e.preventDefault()
        applyGcodePaneHeight(GCODE_PANE_MIN_HEIGHT, true)
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        applyGcodePaneHeight(gcodePaneMaxHeight(), true)
        return
      }
      let delta = 0
      if (e.key === 'ArrowUp') delta = e.shiftKey ? 40 : 16
      else if (e.key === 'ArrowDown') delta = e.shiftKey ? -40 : -16
      else return
      e.preventDefault()
      applyGcodePaneHeight(gcodePaneHeight + delta, true)
    })

    resizer.addEventListener('dblclick', function () {
      applyGcodePaneHeight(GCODE_PANE_DEFAULT_HEIGHT, true)
    })
  }

  function bindControls () {
    els.btnOpen.addEventListener('click', openSvgViaDialog)
    els.btnOpenEmpty.addEventListener('click', openSvgViaDialog)
    els.dropZone.addEventListener('click', openSvgViaDialog)
    els.btnSaveGcode.addEventListener('click', saveGcode)
    els.btnSaveSmall.addEventListener('click', saveGcode)
    els.btnExportSvg.addEventListener('click', exportSvg)
    els.btnSaveSvg.addEventListener('click', function () { saveSvg(true) })
    els.btnCopy.addEventListener('click', copyGcode)
    els.btnCopySmall.addEventListener('click', copyGcode)
    bindGcodeResizer()
    window.addEventListener('resize', function () {
      applyGcodePaneHeight()
    })
    els.btnReset.addEventListener('click', resetSettings)
    els.btnFit.addEventListener('click', function () { converter.fitToView() })
    els.btnZoomIn.addEventListener('click', function () { converter.zoomIn() })
    els.btnZoomOut.addEventListener('click', function () { converter.zoomOut() })
    els.btnToggleOrder.addEventListener('click', toggleOrderNumbers)

    els.btnOptimizeOrder.addEventListener('click', openOptimizerDialog)
    els.btnOrderOptimizeClose.addEventListener('click', function () { closeOptimizerDialog(true) })
    els.btnOrderOptimizeCancel.addEventListener('click', function () { closeOptimizerDialog(true) })
    els.btnOrderOptimizeApply.addEventListener('click', applyOptimizerDialog)
    els.orderOptimizeModal.addEventListener('click', function (e) {
      if (e.target === els.orderOptimizeModal) closeOptimizerDialog(true)
    })

    els.btnClearSelectedPath.addEventListener('click', clearSelectedPath)
    els.path_direction.addEventListener('change', function () {
      if (!selectedPathId) return
      const value = els.path_direction.value
      converter.setPathDirection(selectedPathId,
        value === 'reversed' ? true : (value === 'normal' ? false : null))
    })
    els.path_leadout_type.addEventListener('change', function () {
      if (!selectedPathId) return
      converter.setPathLeadOut(selectedPathId, { type: els.path_leadout_type.value })
    })
    els.path_leadout_length.addEventListener('change', applySelectedPathLength)
    els.path_leadout_length.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        applySelectedPathLength()
        els.path_leadout_length.blur()
      }
    })
    els.path_leadin_type.addEventListener('change', function () {
      if (!selectedPathId) return
      converter.setPathLeadIn(selectedPathId, { type: els.path_leadin_type.value })
    })
    els.path_leadin_length.addEventListener('change', applySelectedPathLeadInLength)
    els.path_leadin_length.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        applySelectedPathLeadInLength()
        els.path_leadin_length.blur()
      }
    })

    els.path_entry_offset.addEventListener('input', function () {
      if (!selectedPathId) return
      const value = parseFloat(els.path_entry_offset.value)
      if (!Number.isFinite(value)) return
      converter.setPathEntryOffset(selectedPathId, value)
    })
    els.btnClearEntryOffset.addEventListener('click', function () {
      if (!selectedPathId) return
      converter.setPathEntryOffset(selectedPathId, null)
    })

    // Drag an order-number handle along its closed path to slide the entry.
    els.canvasArea.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return
      const target = e.target
      const label = target && target.closest ? target.closest('.order-label') : null
      if (!label) return
      const id = label.dataset.pathId
      if (!id) return
      selectPath(id, true)
      const item = latestState && latestState.order
        ? latestState.order.find(function (entry) { return entry.id === id })
        : null
      if (!item || !item.closed) return
      if (entryDrag) finishEntryDrag()
      e.preventDefault()
      entryDrag = { id: id, x: e.clientX, y: e.clientY }
      document.body.classList.add('sliding-entry')
      window.addEventListener('pointermove', onEntryDragMove)
      window.addEventListener('pointerup', finishEntryDrag)
      window.addEventListener('pointercancel', finishEntryDrag)
    })

    els.tab2d.addEventListener('click', function () { switchView('2d') })
    els.tab3d.addEventListener('click', function () { switchView('3d') })

    els.knifeProfile.addEventListener('change', function () {
      applyProfile(els.knifeProfile.value, true)
    })
    els.btnSaveProfile.addEventListener('click', saveProfile)
    els.btnRevertProfile.addEventListener('click', revertProfile)
    els.btnDeleteProfile.addEventListener('click', deleteProfile)
    els.btnCalibSvg.addEventListener('click', loadCalibrationPattern)
    els.btnApplyCalib.addEventListener('click', applyCalibrationRadius)
    els.calibRadius.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') applyCalibrationRadius()
    })

    const inputs = document.querySelectorAll('[data-setting]')
    inputs.forEach(function (input) {
      if (input.type === 'checkbox') {
        input.addEventListener('change', function () { applyPartialFromInput(input, false) })
      } else if (input.tagName === 'SELECT') {
        input.addEventListener('change', function () { applyPartialFromInput(input, false) })
      } else {
        input.addEventListener('input', function () { schedulePartialFromInput(input) })
        input.addEventListener('change', function () {
          cancelPendingInput()
          applyPartialFromInput(input, true)
        })
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            cancelPendingInput()
            applyPartialFromInput(input, true)
            input.blur()
          }
        })
      }
    })

    window.addEventListener('keydown', function (e) {
      if (!els.orderOptimizeModal || els.orderOptimizeModal.classList.contains('hidden')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        closeOptimizerDialog(true)
        return
      }
      if (e.key === 'Tab') trapOptimizerDialogFocus(e)
    })

    // Space toggles 3D playback when the simulator tab is active and the
    // user is not typing in a field.
    window.addEventListener('keydown', function (e) {
      if (e.code !== 'Space' || currentView !== '3d' || !sim) return
      if (els.orderOptimizeModal && !els.orderOptimizeModal.classList.contains('hidden')) return
      const tag = (e.target && e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return
      e.preventDefault()
      const state = sim.getState()
      if (state.playing) sim.pause()
      else sim.play()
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
      const filePath = api && api.getPathForFile ? api.getPathForFile(svgFile) : null
      reader.onload = function () {
        loadSvgContent(String(reader.result), svgFile.name, filePath)
      }
      reader.onerror = function () {
        showToast('Could not read the dropped file.', 'error')
      }
      reader.readAsText(svgFile)
    })

    // Resize active canvas with the window.
    maps.resizeObserver = new ResizeObserver(function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf)
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = null
        if (currentView === '2d') converter.resize()
        else if (simInitialized) sim.resize()
      })
    })
    maps.resizeObserver.observe(els.canvasArea)
    maps.resizeObserver.observe(els.threeArea)
  }

  function bindMenuAndIpc () {
    if (!api) return
    api.onMenuAction(function (action) {
      switch (action) {
        case 'open-svg': openSvgViaDialog(); break
        case 'save-gcode': saveGcode(); break
        case 'export-svg': exportSvg(); break
        case 'fit-view': converter.fitToView(); break
        case 'reset-settings': resetSettings(); break
        case 'view-2d': switchView('2d'); break
        case 'view-3d': switchView('3d'); break
        case 'load-calibration': loadCalibrationPattern(); break
      }
    })
    api.onFileOpen(function (data) {
      if (data && data.content) loadSvgContent(data.content, data.fileName, data.filePath)
    })
  }

  function start () {
    cacheElements()
    bindInfoTips()
    bindMenuAndIpc()

    const storedUi = loadUiPreferences()
    const storedPaneHeight = Number(storedUi.gcodePaneHeight)
    if (Number.isFinite(storedPaneHeight)) gcodePaneHeightTarget = storedPaneHeight
    applyGcodePaneHeight()

    if (api && api.getAppInfo) {
      api.getAppInfo().then(function (info) {
        const badge = document.getElementById('appVersion')
        if (badge && info && info.version) badge.textContent = 'v' + info.version
      }).catch(function () { /* ignore */ })
    }

    loadProfiles()
    renderProfileSelect()

    const stored = loadStoredSettings()
    const initialSettings = Object.assign({}, converter.DEFAULT_SETTINGS, stored)
    setInputValues(initialSettings)

    converter.init({
      canvas: els.canvas,
      board: els.canvasArea,
      onOrderLabelClick: function (id) {
        selectPath(id, true)
      },
      onChange: function (state) {
        updateUiFromState(state)
      }
    })

    const applied = converter.applySettings(initialSettings)
    setInputValues(applied)
    updateUiFromState(converter.getState())
    updateProfileUi(applied)
    bindControls()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start)
  } else {
    start()
  }
})()
