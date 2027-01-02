/* global paper */
(function (global) {
  'use strict'

  const DEFAULT_SETTINGS = {
    mirror: false,
    cut_border: true,
    knife_size: 0.35,
    feed_rate: 2540.0,
    feed_rate_z: 762.0,
    mov_depth: 10.0,
    rot_depth: 0.4,
    cut_depth: 0.0,
    precision: 0.1,
    curve_quality: 0.5,
    angle_threshold: 0.5,
    line_width_2d: 0.55,
    line_width_3d: 0,
    material_thickness: 0.5,
    blade_width: 0.6,
    blade_length: 24,
    show_original: true,
    show_order: true,
    show_fills: true,
    reduce_swivel: false,
    optimize_travel: true,
    optimize_inner_first: false,
    optimize_groups: false,
    optimize_start: true,
    optimize_direction: true,
    optimize_border_last: true,
    overcut_mode: 'none',
    overcut_distance: 0.5,
    leadin_mode: 'none',
    leadin_distance: 0.5,
    initial_align_enabled: true,
    initial_align_x: 0,
    initial_align_below: 1.35,
    initial_align_length: 1.4
  }

  const OVERCUT_MODES = ['none', 'line', 'extend']

  const OPTIMIZER_SETTING_KEYS = [
    'optimize_travel',
    'optimize_inner_first',
    'optimize_groups',
    'reduce_swivel',
    'optimize_start',
    'optimize_direction',
    'optimize_border_last'
  ]

  const SETTING_LIMITS = {
    knife_size: { min: 0.01, max: 50 },
    feed_rate: { min: 1, max: 100000 },
    feed_rate_z: { min: 1, max: 100000 },
    mov_depth: { min: 0, max: 500 },
    rot_depth: { min: -50, max: 500 },
    cut_depth: { min: -50, max: 50 },
    precision: { min: 0.01, max: 50 },
    curve_quality: { min: 0, max: 180 },
    angle_threshold: { min: 0, max: 180 },
    line_width_2d: { min: 0.05, max: 50 },
    line_width_3d: { min: 0, max: 50 },
    material_thickness: { min: 0, max: 1000 },
    blade_width: { min: 0.1, max: 20 },
    blade_length: { min: 1, max: 200 },
    overcut_distance: { min: 0, max: 100 },
    leadin_distance: { min: 0, max: 100 },
    initial_align_x: { min: -10000, max: 10000 },
    initial_align_below: { min: 0, max: 10000 },
    initial_align_length: { min: 0, max: 10000 }
  }

  let paperReady = false
  let project = null
  let canvasEl = null
  let boardEl = null

  let settings = Object.assign({}, DEFAULT_SETTINGS)
  let source = null // { materialWidth, materialHeight, paths: normalized unmirrored geometries, fileName }
  let fileName = ''
  let warnings = []
  let projectRestored = false

  const PROJECT_METADATA_ID = 'dragknife-project'
  const PROJECT_FORMAT = 'drag-knife-calculator-project'
  const PROJECT_VERSION = 1

  let backgroundLayer = null
  let gridLayer = null
  let originLayer = null
  let ghostLayer = null
  let alignLayer = null
  let pathLayer = null
  let leadOutLayer = null
  let arcLayer = null

  let convertedPaths = []
  let referencePolylines = []
  let materialShape = null
  let initialKnifePosition = null
  let initialKnifeTangent = null
  let gcode = ''
  let stats = emptyStats()
  let onChange = null

  // Cut order / entry point state
  let pathOrder = null // concrete array of path ids ('p0'..., 'border') or null before first resolve
  let orderLabel = 'Auto'
  let orderInfo = []
  let orderLabelsEl = null
  let orderLabelEls = []
  let orderLabelStyleSheet = null
  let orderLabelStyleSheetChecked = false
  let pathLeadOutOverrides = {} // path id -> { type?: 'none'|'line'|'extend', length?: number }
  let pathLeadInOverrides = {} // path id -> { type?: 'none'|'line'|'extend', length?: number }
  let pathDirectionOverrides = {} // path id -> true (reversed) / false (forward); absent = automatic
  let pathEntryOffsets = {} // closed path id -> manual entry arc offset in mm
  let currentEntryPaths = {}
  let solverPolylines = []
  let leadOverlayPolylines = { leadIns: [], leadOuts: [] }
  let onOrderLabelClick = null

  // View transform: screen = (zoom * x + tx, -zoom * y + ty)
  const viewState = { zoom: 1, tx: 0, ty: 0, fitted: false }
  const FIT_PADDING = 48

  function getInitialAlignment () {
    const enabled = !!settings.initial_align_enabled
    const rawX = Number(settings.initial_align_x)
    const rawBelow = Number(settings.initial_align_below)
    const rawLength = Number(settings.initial_align_length)
    const x = Number.isFinite(rawX) ? rawX : DEFAULT_SETTINGS.initial_align_x
    const below = Number.isFinite(rawBelow)
      ? Math.max(rawBelow, 0)
      : DEFAULT_SETTINGS.initial_align_below
    const length = Number.isFinite(rawLength)
      ? Math.max(rawLength, 0)
      : DEFAULT_SETTINGS.initial_align_length
    return {
      enabled: enabled,
      active: enabled && length > 1e-9,
      x: x,
      below: below,
      length: length,
      start: { x: x, y: -below },
      end: { x: x + length, y: -below }
    }
  }

  function emptyStats () {
    return {
      width: 0,
      height: 0,
      pathCount: 0,
      gcodeLines: 0,
      toolpathLength: 0,
      estimatedMinutes: 0,
      travelDistance: 0
    }
  }

  function clampSetting (key, value) {
    const limits = SETTING_LIMITS[key]
    if (limits) {
      if (!Number.isFinite(value)) return DEFAULT_SETTINGS[key]
      if (value < limits.min) return limits.min
      if (value > limits.max) return limits.max
    }
    return value
  }

  function init (options) {
    if (paperReady) return
    canvasEl = options.canvas
    boardEl = options.board || options.canvas.parentElement
    onChange = options.onChange || null
    onOrderLabelClick = options.onOrderLabelClick || null

    paper.setup(canvasEl)
    paper.settings.insertItems = false
    project = paper.project
    paperReady = true

    if (!orderLabelsEl && boardEl) {
      orderLabelsEl = document.createElement('div')
      orderLabelsEl.className = 'order-labels'
      orderLabelsEl.setAttribute('aria-hidden', 'true')
      boardEl.appendChild(orderLabelsEl)
    }

    attachPointerHandlers()
    resize()
  }

  function getSettings () {
    return Object.assign({}, settings)
  }

  function normalizeSettings (next) {
    const out = Object.assign({}, settings)
    if (next) {
      Object.keys(DEFAULT_SETTINGS).forEach(function (key) {
        if (!(key in next)) return
        if (typeof DEFAULT_SETTINGS[key] === 'boolean') {
          out[key] = !!next[key]
        } else if (key === 'overcut_mode' || key === 'leadin_mode') {
          const mode = String(next[key])
          out[key] = OVERCUT_MODES.indexOf(mode) >= 0 ? mode : DEFAULT_SETTINGS[key]
        } else if (key === 'mirror' || key === 'cut_border' || key === 'show_original') {
          out[key] = !!next[key]
        } else {
          const n = Number(next[key])
          out[key] = clampSetting(key, n)
        }
      })
    }
    return out
  }

  function applySettings (next) {
    settings = normalizeSettings(next)
    if (source) {
      rebuild()
    } else if (paperReady) {
      updateView()
    }
    return getSettings()
  }

  function resetSettings () {
    settings = Object.assign({}, DEFAULT_SETTINGS)
    if (source) rebuild()
    return getSettings()
  }

  // Convert CSS/SVG length attributes to millimetres. Unitless lengths are
  // CSS pixels (96 dpi) per the SVG specification.
  const UNIT_TO_MM = {
    mm: 1,
    cm: 10,
    in: 25.4,
    pt: 25.4 / 72,
    pc: 25.4 / 6,
    px: 25.4 / 96,
    m: 1000
  }

  function parseSvgLength (raw) {
    if (raw == null) return null
    const text = String(raw).trim()
    if (!text || /%$/.test(text)) return null
    const match = text.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-zA-Z]*)$/)
    if (!match) return null
    const value = parseFloat(match[1])
    if (!Number.isFinite(value)) return null
    const unit = (match[2] || '').toLowerCase()
    if (!unit) {
      const mm = value * UNIT_TO_MM.px
      return { mm: mm, px: value }
    }
    if (!(unit in UNIT_TO_MM)) return null
    const mm = value * UNIT_TO_MM[unit]
    return { mm: mm, px: mm / UNIT_TO_MM.px }
  }

  function formatSvgMm (value) {
    return String(Math.round(value * 100000) / 100000)
  }

  // Paper.js parses width/height as raw numbers and ignores SVG units. Rewrite
  // the root <svg> size so the imported geometry is always in millimetres and
  // respects the SVG viewBox / preserveAspectRatio rules.
  function normalizeSvgForImport (svgText) {
    const result = { svg: svgText, warnings: [] }
    let doc = null
    try {
      doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
    } catch (err) {
      return result
    }
    const root = doc && doc.documentElement
    if (!root || root.nodeName.toLowerCase() !== 'svg') return result
    if (doc.getElementsByTagName('parsererror').length) return result

    if (root.getElementsByTagName('text').length) {
      result.warnings.push('Text elements are ignored; convert text to outlines/paths before cutting.')
    }
    if (root.getElementsByTagName('image').length || root.getElementsByTagName('foreignObject').length) {
      result.warnings.push('Raster images are ignored; only vector paths are converted.')
    }

    const widthLen = parseSvgLength(root.getAttribute('width'))
    const heightLen = parseSvgLength(root.getAttribute('height'))
    if ((widthLen && !(widthLen.mm > 0)) || (heightLen && !(heightLen.mm > 0))) {
      return finishNormalize(doc, result)
    }
    let vb = null
    const vbRaw = root.getAttribute('viewBox')
    if (vbRaw) {
      const nums = vbRaw.trim().split(/[\s,]+/).map(Number)
      if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
        vb = { x: nums[0], y: nums[1], w: nums[2], h: nums[3] }
      }
    }

    if (vb) {
      if (!widthLen && !heightLen) return finishNormalize(doc, result)
      let wMm = widthLen ? widthLen.mm : null
      let hMm = heightLen ? heightLen.mm : null
      if (wMm == null && hMm != null) wMm = hMm * (vb.w / vb.h)
      if (hMm == null && wMm != null) hMm = wMm * (vb.h / vb.w)

      const par = root.getAttribute('preserveAspectRatio') || 'xMidYMid meet'
      if (!/^\s*none\b/i.test(par)) {
        const slice = /\bslice\b/i.test(par)
        const sx = wMm / vb.w
        const sy = hMm / vb.h
        const scale = slice ? Math.max(sx, sy) : Math.min(sx, sy)
        wMm = vb.w * scale
        hMm = vb.h * scale
      }
      root.setAttribute('width', formatSvgMm(wMm))
      root.setAttribute('height', formatSvgMm(hMm))
      return finishNormalize(doc, result)
    }

    // No viewBox: user units are CSS pixels. Introduce an equivalent viewBox
    // in px so Paper.js scales the geometry to real millimetres.
    if (!widthLen && !heightLen) return finishNormalize(doc, result)
    let wPx = widthLen ? widthLen.px : null
    let hPx = heightLen ? heightLen.px : null
    if (wPx == null && hPx != null) wPx = hPx
    if (hPx == null && wPx != null) hPx = wPx
    if (!(wPx > 0) || !(hPx > 0)) return finishNormalize(doc, result)
    const wMm = wPx * UNIT_TO_MM.px
    const hMm = hPx * UNIT_TO_MM.px
    root.setAttribute('viewBox', '0 0 ' + formatSvgMm(wPx) + ' ' + formatSvgMm(hPx))
    root.setAttribute('width', formatSvgMm(wMm))
    root.setAttribute('height', formatSvgMm(hMm))
    root.setAttribute('preserveAspectRatio', 'none')
    return finishNormalize(doc, result)
  }

  function finishNormalize (doc, result) {
    try {
      result.svg = new XMLSerializer().serializeToString(doc)
    } catch (err) {
      // Keep the original SVG text if serialization fails.
    }
    return result
  }

  function xmlEscape (value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  }

  function sanitizeLeadOverrideMap (raw) {
    const out = {}
    if (!raw || typeof raw !== 'object') return out
    Object.keys(raw).forEach(function (id) {
      const value = raw[id]
      if (!value || typeof value !== 'object') return
      const entry = {}
      if (typeof value.type === 'string' && OVERCUT_MODES.indexOf(value.type) >= 0) {
        entry.type = value.type
      }
      if (value.length !== undefined && value.length !== null) {
        const n = Number(value.length)
        if (Number.isFinite(n) && n >= 0) entry.length = n
      }
      if (Object.keys(entry).length) out[String(id)] = entry
    })
    return out
  }

  function cloneLeadOverrideMap (raw) {
    const out = {}
    if (!raw || typeof raw !== 'object') return out
    Object.keys(raw).forEach(function (id) {
      const value = raw[id]
      if (!value || typeof value !== 'object') return
      const entry = {}
      if (value.type) entry.type = value.type
      if (value.length !== undefined && value.length !== null) entry.length = value.length
      if (Object.keys(entry).length) out[id] = entry
    })
    return out
  }

  function sanitizeOrder (raw) {
    if (!Array.isArray(raw)) return null
    const list = raw.filter(function (id) { return typeof id === 'string' && id.length > 0 })
    return list.length ? list : null
  }

  function sanitizeEntryOffsets (raw) {
    const out = {}
    if (!raw || typeof raw !== 'object') return out
    Object.keys(raw).forEach(function (id) {
      const value = Number(raw[id])
      if (Number.isFinite(value)) out[String(id)] = value
    })
    return out
  }

  function cloneEntryOffsets (raw) {
    const out = {}
    if (!raw || typeof raw !== 'object') return out
    Object.keys(raw).forEach(function (id) {
      const value = Number(raw[id])
      if (Number.isFinite(value)) out[id] = value
    })
    return out
  }

  function sanitizeDirectionOverrides (raw) {
    const out = {}
    if (!raw || typeof raw !== 'object') return out
    Object.keys(raw).forEach(function (id) {
      if (raw[id] === true || raw[id] === false) out[String(id)] = raw[id]
    })
    return out
  }

  function cloneDirectionOverrides (raw) {
    return sanitizeDirectionOverrides(raw)
  }

  function getDirectionOverride (id) {
    if (!Object.prototype.hasOwnProperty.call(pathDirectionOverrides, id)) return null
    return pathDirectionOverrides[id]
  }

  function extractProjectMetadata (svgText) {
    if (!svgText || svgText.indexOf(PROJECT_METADATA_ID) < 0) return null
    try {
      const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
      if (!doc || doc.getElementsByTagName('parsererror').length) return null
      const meta = doc.getElementById(PROJECT_METADATA_ID) ||
        doc.querySelector('[id="' + PROJECT_METADATA_ID + '"]')
      if (!meta) return null
      const raw = (meta.textContent || '').trim()
      if (!raw) return null
      const data = JSON.parse(raw)
      if (!data || data.format !== PROJECT_FORMAT) return null
      return data
    } catch (err) {
      return null
    }
  }

  function hashString (value) {
    const str = String(value || '')
    let h1 = 0xdeadbeef ^ 0
    let h2 = 0x41c6ce57 ^ 0
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i)
      h1 = Math.imul(h1 ^ ch, 2654435761)
      h2 = Math.imul(h2 ^ ch, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
      Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (h2 >>> 0).toString(16).padStart(8, '0') +
      (h1 >>> 0).toString(16).padStart(8, '0')
  }

  // Canonical signature of the SVG payload excluding embedded project
  // metadata. It ignores formatting/comments but changes whenever elements,
  // attributes, geometry or ordering in the SVG are modified.
  function svgContentSignature (svgText) {
    if (typeof svgText !== 'string') return ''
    try {
      const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
      if (!doc || doc.getElementsByTagName('parsererror').length) return svgText
      const root = doc.documentElement
      if (!root) return svgText
      const parts = []
      function walk (node) {
        if (!node) return
        if (node.nodeType === 1) {
          const id = node.getAttribute ? node.getAttribute('id') : null
          if (id === PROJECT_METADATA_ID) return
          const tag = node.nodeName.toLowerCase()
          const attrs = []
          if (node.attributes) {
            for (let i = 0; i < node.attributes.length; i++) {
              const attr = node.attributes[i]
              attrs.push(attr.name + '=' + attr.value)
            }
          }
          attrs.sort()
          parts.push('<' + tag + ' ' + attrs.join(' ') + '>')
          const children = node.childNodes || []
          for (let i = 0; i < children.length; i++) walk(children[i])
          parts.push('</' + tag + '>')
        } else if (node.nodeType === 3) {
          const text = String(node.nodeValue || '').replace(/\s+/g, ' ').trim()
          if (text) parts.push(text)
        }
      }
      walk(root)
      return parts.join('')
    } catch (err) {
      return svgText
    }
  }

  function svgContentHash (svgText) {
    return hashString(svgContentSignature(svgText))
  }

  function stripProjectMetadata (svgText) {
    try {
      const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
      if (!doc || doc.getElementsByTagName('parsererror').length) return svgText
      const meta = doc.getElementById(PROJECT_METADATA_ID) ||
        doc.querySelector('[id="' + PROJECT_METADATA_ID + '"]')
      if (!meta || !meta.parentNode) return svgText
      meta.parentNode.removeChild(meta)
      return new XMLSerializer().serializeToString(doc)
    } catch (err) {
      return svgText
    }
  }

  function loadSvgText (svgText, name) {
    if (!paperReady) throw new Error('Converter is not initialized')
    if (typeof svgText !== 'string' || !svgText.trim()) {
      throw new Error('The SVG file is empty.')
    }

    const rawProjectMeta = extractProjectMetadata(svgText)
    let projectMeta = null
    let projectWarning = ''
    if (rawProjectMeta) {
      const hasSource = typeof rawProjectMeta.sourceSvg === 'string' && rawProjectMeta.sourceSvg.trim().length > 0
      const storedHash = typeof rawProjectMeta.contentHash === 'string' ? rawProjectMeta.contentHash : ''
      const currentHash = storedHash ? svgContentHash(svgText) : ''
      const sourceHash = hasSource ? hashString(rawProjectMeta.sourceSvg) : ''
      const storedSourceHash = typeof rawProjectMeta.sourceSvgHash === 'string'
        ? rawProjectMeta.sourceSvgHash
        : ''
      const versionOk = rawProjectMeta.version === undefined ||
        (typeof rawProjectMeta.version === 'number' && rawProjectMeta.version <= PROJECT_VERSION)
      if (!versionOk) {
        projectWarning = 'Stored settings were ignored because the SVG project metadata version is not supported.'
      } else if (!storedHash) {
        projectWarning = 'Stored settings were ignored because the SVG project metadata is incomplete.'
      } else if (storedHash !== currentHash) {
        projectWarning = 'Stored settings were ignored because the SVG content changed since export.'
      } else if (!hasSource) {
        projectWarning = 'Stored settings were ignored because the embedded source artwork is missing.'
      } else if (storedSourceHash && storedSourceHash !== sourceHash) {
        projectWarning = 'Stored settings were ignored because the embedded source artwork changed.'
      } else {
        projectMeta = rawProjectMeta
      }
    }

    let importSvgText = svgText
    if (projectMeta) {
      importSvgText = projectMeta.sourceSvg
      if (projectMeta.settings && typeof projectMeta.settings === 'object') {
        settings = normalizeSettings(Object.assign({}, DEFAULT_SETTINGS, projectMeta.settings))
      }
    } else if (rawProjectMeta) {
      importSvgText = stripProjectMetadata(svgText)
    }

    const prepared = normalizeSvgForImport(importSvgText)
    warnings = prepared.warnings
    if (projectWarning) warnings.push(projectWarning)

    let imported = null
    try {
      imported = project.importSVG(prepared.svg, { expandShapes: true, insert: false })
    } catch (err) {
      throw new Error('Could not parse SVG: ' + (err && err.message ? err.message : err))
    }
    if (!imported) throw new Error('Could not parse SVG.')

    const rawPaths = collectRawPaths(imported)
    if (!rawPaths.length) {
      throw new Error('No vector paths were found in this SVG.')
    }

    const overallBounds = unionBounds(rawPaths.map(function (p) { return p.bounds }))

    // A full-sheet rectangle (first/background shape in many laser exports) is
    // used as the material boundary and is not itself cut unless "Cut Border"
    // is enabled. If no such shape exists, the artwork bounds become the
    // material boundary.
    let materialCandidate = null
    if (rawPaths.length > 1) {
      let bestArea = 0
      rawPaths.forEach(function (p) {
        if (!p.isRect) return
        if (p.geometry && p.geometry.isCompound) return
        if (!rectContainsRect(p.bounds, overallBounds, 0.01)) return
        const area = p.bounds.width * p.bounds.height
        if (area > bestArea) {
          bestArea = area
          materialCandidate = p
        }
      })
    }

    const materialBounds = materialCandidate ? materialCandidate.bounds : overallBounds
    if (materialBounds.width <= 0 || materialBounds.height <= 0) {
      throw new Error('The SVG has zero width or height.')
    }

    const width = materialBounds.width
    const height = materialBounds.height

    const contentRaw = rawPaths.filter(function (p) { return p !== materialCandidate })

    const normalizedPaths = contentRaw.map(function (p) {
      return transformGeometry(p.geometry, materialBounds, width, height, false)
    })

    source = {
      materialWidth: width,
      materialHeight: height,
      paths: normalizedPaths,
      fileName: name || '',
      rawSvgText: importSvgText
    }
    fileName = name || ''
    viewState.fitted = false
    pathOrder = null
    orderLabel = 'Auto'
    orderInfo = []
    pathLeadOutOverrides = {}
    pathLeadInOverrides = {}
    pathDirectionOverrides = {}
    pathEntryOffsets = {}
    currentEntryPaths = {}
    solverPolylines = []
    leadOverlayPolylines = { leadIns: [], leadOuts: [] }
    projectRestored = false

    if (projectMeta) {
      projectRestored = true
      if (projectMeta.order !== undefined) pathOrder = sanitizeOrder(projectMeta.order)
      if (typeof projectMeta.orderLabel === 'string' && projectMeta.orderLabel.trim()) {
        orderLabel = projectMeta.orderLabel
      } else if (pathOrder) {
        orderLabel = 'Custom'
      }
      pathLeadOutOverrides = sanitizeLeadOverrideMap(projectMeta.pathLeadOutOverrides)
      pathLeadInOverrides = sanitizeLeadOverrideMap(projectMeta.pathLeadInOverrides)
      pathDirectionOverrides = sanitizeDirectionOverrides(projectMeta.pathDirectionOverrides)
      pathEntryOffsets = sanitizeEntryOffsets(projectMeta.pathEntryOffsets)
    }

    rebuild()
    fitToView()
    emitChange()
  }

  function clearSource () {
    source = null
    fileName = ''
    warnings = []
    convertedPaths = []
    gcode = ''
    stats = emptyStats()
    pathOrder = null
    orderLabel = 'Auto'
    orderInfo = []
    pathLeadOutOverrides = {}
    pathLeadInOverrides = {}
    pathDirectionOverrides = {}
    pathEntryOffsets = {}
    currentEntryPaths = {}
    solverPolylines = []
    leadOverlayPolylines = { leadIns: [], leadOuts: [] }
    projectRestored = false
    if (paperReady) {
      project.clear()
      backgroundLayer = gridLayer = originLayer = ghostLayer = pathLayer = leadOutLayer = arcLayer = null
      referencePolylines = []
      paper.view.update()
    }
    renderOrderLabels()
    emitChange()
  }

  function clamp01 (value) {
    const n = Number(value)
    if (!Number.isFinite(n)) return 0
    return Math.max(0, Math.min(1, n))
  }

  function paperColorInfo (color) {
    if (!color) return null
    const comps = color.components
    if (!comps || comps.length < 3) return null
    const r = Number(comps[0])
    const g = Number(comps[1])
    const b = Number(comps[2])
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null
    const alpha = typeof color.alpha === 'number'
      ? color.alpha
      : (comps.length > 3 ? Number(comps[3]) : 1)
    return {
      rgb: [clamp01(r), clamp01(g), clamp01(b)],
      alpha: clamp01(Number.isFinite(alpha) ? alpha : 1)
    }
  }

  function collectRawPaths (item) {
    const result = []
    let groupCounter = 0
    let orderGroupCounter = 0

    function nextGroupId () {
      return 'g' + (groupCounter++)
    }

    function nextOrderGroupId () {
      return 'og' + (orderGroupCounter++)
    }

    function addPathNode (node, style) {
      const geometry = extractBakedGeometry(node)
      if (!geometry || !geometry.segments.length) return
      const bounds = geometryBounds(geometry)
      if (bounds.width <= 1e-7 && bounds.height <= 1e-7) return
      const fill = style && style.fill ? style.fill : null
      geometry.fillRgb = fill ? fill.rgb.slice() : null
      geometry.fillAlpha = fill ? fill.alpha : 0
      geometry.fillRule = style && style.fillRule ? style.fillRule : 'nonzero'
      geometry.groupId = style && style.groupId ? style.groupId : nextGroupId()
      geometry.orderGroupId = style && style.orderGroupId
        ? style.orderGroupId
        : nextOrderGroupId()
      geometry.hasFill = !!fill
      geometry.isCompound = !!(style && style.isCompound)
      result.push({
        geometry: geometry,
        bounds: bounds,
        isRect: isAxisAlignedRect(geometry)
      })
    }

    function visit (node, context) {
      if (!node) return
      const className = node.className
      const nodeOpacity = (typeof node.opacity === 'number' && Number.isFinite(node.opacity))
        ? node.opacity
        : 1
      const nextOpacity = context.opacity * nodeOpacity

      if (className === 'CompoundPath') {
        const info = node.fillColor ? paperColorInfo(node.fillColor) : context.fill
        const fill = info && info.alpha > 0.001
          ? { rgb: info.rgb.slice(), alpha: info.alpha }
          : null
        const fillRule = node.fillRule || context.fillRule || 'nonzero'
        const groupId = nextGroupId()
        const orderGroupId = context.orderGroupId || nextOrderGroupId()
        const children = node.children || []
        for (let i = 0; i < children.length; i++) {
          visit(children[i], {
            fill: fill,
            fillRule: fillRule,
            opacity: nextOpacity,
            groupId: groupId,
            orderGroupId: orderGroupId,
            forceParentFill: true,
            isCompound: true,
            atRoot: false
          })
        }
        return
      }

      if (className === 'Group') {
        const info = node.fillColor ? paperColorInfo(node.fillColor) : context.fill
        const fill = info && info.alpha > 0.001
          ? { rgb: info.rgb.slice(), alpha: info.alpha }
          : null
        const fillRule = node.fillRule || context.fillRule || 'nonzero'
        // The imported SVG root is usually a Group. Only nested groups count
        // as explicit SVG groups for the "keep groups together" option.
        const orderGroupId = context.atRoot
          ? context.orderGroupId
          : (context.orderGroupId || nextOrderGroupId())
        const children = node.children || []
        for (let i = 0; i < children.length; i++) {
          visit(children[i], {
            fill: fill,
            fillRule: fillRule,
            opacity: nextOpacity,
            groupId: null,
            orderGroupId: orderGroupId,
            forceParentFill: false,
            isCompound: false,
            atRoot: false
          })
        }
        return
      }

      if (className === 'Path') {
        const info = context.forceParentFill
          ? context.fill
          : (node.fillColor ? paperColorInfo(node.fillColor) : null)
        const fill = info && info.alpha > 0.001
          ? { rgb: info.rgb.slice(), alpha: clamp01(info.alpha * nextOpacity) }
          : null
        const fillRule = context.forceParentFill
          ? (context.fillRule || 'nonzero')
          : (node.fillRule || 'nonzero')
        const groupId = context.forceParentFill && context.groupId
          ? context.groupId
          : nextGroupId()
        addPathNode(node, {
          fill: fill,
          fillRule: fillRule,
          groupId: groupId,
          orderGroupId: context.orderGroupId || nextOrderGroupId(),
          isCompound: !!context.isCompound
        })
        return
      }

      if (node.children) {
        const children = node.children
        for (let i = 0; i < children.length; i++) {
          visit(children[i], Object.assign({}, context, { atRoot: false }))
        }
      }
    }

    visit(item, {
      fill: null,
      fillRule: 'nonzero',
      opacity: 1,
      groupId: null,
      orderGroupId: null,
      forceParentFill: false,
      isCompound: false,
      atRoot: true
    })
    return result
  }

  function extractBakedGeometry (path) {
    if (!path.segments || !path.segments.length) return null
    const matrix = path.getGlobalMatrix()
    const segments = []
    for (let i = 0; i < path.segments.length; i++) {
      const seg = path.segments[i]
      const p = matrix.transform(seg.point)
      const inPt = matrix.transform(seg.point.add(seg.handleIn))
      const outPt = matrix.transform(seg.point.add(seg.handleOut))
      segments.push({
        point: [p.x, p.y],
        handleIn: [inPt.x - p.x, inPt.y - p.y],
        handleOut: [outPt.x - p.x, outPt.y - p.y]
      })
    }
    return { closed: !!path.closed, segments: segments }
  }

  function geometryToPaperPath (geom) {
    const p = new paper.Path({ insert: false, closed: !!geom.closed })
    for (let i = 0; i < geom.segments.length; i++) {
      const s = geom.segments[i]
      p.add(new paper.Segment(
        new paper.Point(s.point[0], s.point[1]),
        new paper.Point(s.handleIn[0], s.handleIn[1]),
        new paper.Point(s.handleOut[0], s.handleOut[1])
      ))
    }
    return p
  }

  function geometryBounds (geom) {
    const p = geometryToPaperPath(geom)
    const b = p.bounds
    return {
      left: b.left,
      top: b.top,
      right: b.right,
      bottom: b.bottom,
      width: b.width,
      height: b.height
    }
  }

  function unionBounds (list) {
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.left < left) left = b.left
      if (b.top < top) top = b.top
      if (b.right > right) right = b.right
      if (b.bottom > bottom) bottom = b.bottom
    }
    return {
      left: left,
      top: top,
      right: right,
      bottom: bottom,
      width: right - left,
      height: bottom - top
    }
  }

  function rectContainsRect (outer, inner, tolerance) {
    const t = tolerance || 0
    return outer.left <= inner.left + t &&
      outer.top <= inner.top + t &&
      outer.right >= inner.right - t &&
      outer.bottom >= inner.bottom - t
  }

  function isZero (n) {
    return Math.abs(n) < 1e-7
  }

  function isAxisAlignedRect (geom) {
    if (!geom.closed || geom.segments.length !== 4) return false
    for (let i = 0; i < 4; i++) {
      const s = geom.segments[i]
      if (!isZero(s.handleIn[0]) || !isZero(s.handleIn[1]) ||
          !isZero(s.handleOut[0]) || !isZero(s.handleOut[1])) {
        return false
      }
      const n = geom.segments[(i + 1) % 4]
      const dx = Math.abs(n.point[0] - s.point[0])
      const dy = Math.abs(n.point[1] - s.point[1])
      if (dx > 1e-6 && dy > 1e-6) return false
    }
    return true
  }

  function copyGeometryStyle (src, dst) {
    dst.fillRgb = src.fillRgb ? src.fillRgb.slice() : null
    dst.fillAlpha = Number.isFinite(src.fillAlpha) ? src.fillAlpha : 0
    dst.fillRule = src.fillRule || 'nonzero'
    dst.groupId = src.groupId || ''
    dst.orderGroupId = src.orderGroupId || ''
    dst.hasFill = !!src.hasFill
    dst.isCompound = !!src.isCompound
    return dst
  }

  function transformGeometry (geom, materialBounds, width, height, mirror) {
    const segments = geom.segments.map(function (s) {
      let x = s.point[0] - materialBounds.left
      let y = materialBounds.bottom - s.point[1]
      let hix = s.handleIn[0]
      let hiy = -s.handleIn[1]
      let hox = s.handleOut[0]
      let hoy = -s.handleOut[1]
      if (mirror) {
        x = width - x
        hix = -hix
        hox = -hox
      }
      return {
        point: [x, y],
        handleIn: [hix, hiy],
        handleOut: [hox, hoy]
      }
    })
    return copyGeometryStyle(geom, { closed: !!geom.closed, segments: segments })
  }

  function mirrorGeometry (geom, width) {
    const segments = geom.segments.map(function (s) {
      return {
        point: [width - s.point[0], s.point[1]],
        handleIn: [-s.handleIn[0], s.handleIn[1]],
        handleOut: [-s.handleOut[0], s.handleOut[1]]
      }
    })
    return copyGeometryStyle(geom, { closed: !!geom.closed, segments: segments })
  }

  function paperPathToPolyline (path, maxStep) {
    const points = []
    if (!path.curves || !path.curves.length) {
      const segs = path.segments || []
      for (let i = 0; i < segs.length; i++) {
        points.push([segs[i].point.x, segs[i].point.y])
      }
      return points
    }
    const step = maxStep || 0.75
    for (let i = 0; i < path.curves.length; i++) {
      const curve = path.curves[i]
      const linear = curve.segment1.handleOut.isZero() && curve.segment2.handleIn.isZero()
      const count = linear ? 1 : Math.min(80, Math.max(6, Math.ceil(curve.length / step)))
      const startAt = i === 0 ? 0 : 1
      for (let k = startAt; k <= count; k++) {
        const loc = curve.getLocationAtTime(k / count)
        points.push([loc.point.x, loc.point.y])
      }
    }
    return points
  }

  function geometryToPolyline (geom, maxStep) {
    return paperPathToPolyline(geometryToPaperPath(geom), maxStep)
  }

  // ---------------------------------------------------------------------
  // Overcut: closed-contour offset (edges, curves and sharp corners)
  // ---------------------------------------------------------------------

  function normalizeVector (x, y) {
    const len = Math.sqrt(x * x + y * y)
    if (!(len > 1e-12)) return null
    return { x: x / len, y: y / len }
  }

  function borderGeometry (width, height) {
    return {
      closed: true,
      segments: [
        { point: [0, 0], handleIn: [0, 0], handleOut: [0, 0] },
        { point: [width, 0], handleIn: [0, 0], handleOut: [0, 0] },
        { point: [width, height], handleIn: [0, 0], handleOut: [0, 0] },
        { point: [0, height], handleIn: [0, 0], handleOut: [0, 0] }
      ]
    }
  }

  function copyPathMetadata (src, dst) {
    dst.pathId = src.pathId
    dst.isBorder = src.isBorder
    dst.fillRgb = src.fillRgb ? src.fillRgb.slice() : null
    dst.fillAlpha = src.fillAlpha
    dst.fillRule = src.fillRule
    dst.groupId = src.groupId
    dst.orderGroupId = src.orderGroupId
    dst.hasFill = src.hasFill
    return dst
  }

  function drawArtworkFills (basePaths) {
    const groups = {}
    const order = []
    basePaths.forEach(function (geom, idx) {
      if (!geom.hasFill || !geom.fillRgb) return
      const baseAlpha = Number.isFinite(geom.fillAlpha) ? geom.fillAlpha : 1
      if (baseAlpha <= 0.001) return
      const alpha = Math.max(0.12, Math.min(0.45, baseAlpha * 0.35))
      const key = geom.groupId || ('solo-' + idx)
      if (!groups[key]) {
        groups[key] = {
          rgb: geom.fillRgb,
          alpha: alpha,
          fillRule: geom.fillRule || 'nonzero',
          geoms: []
        }
        order.push(key)
      }
      groups[key].geoms.push(geom)
    })
    order.forEach(function (key) {
      const group = groups[key]
      const color = new paper.Color(group.rgb[0], group.rgb[1], group.rgb[2], group.alpha)
      if (group.geoms.length > 1) {
        const children = group.geoms.map(function (geom) {
          const child = geometryToPaperPath(geom)
          child.fillColor = color
          child.strokeColor = null
          return child
        })
        const compound = new paper.CompoundPath({
          insert: false,
          children: children,
          fillColor: color,
          fillRule: group.fillRule
        })
        compound.strokeColor = null
        ghostLayer.addChild(compound)
      } else {
        const p = geometryToPaperPath(group.geoms[0])
        p.fillColor = color
        p.fillRule = group.fillRule
        p.strokeColor = null
        ghostLayer.addChild(p)
      }
    })
  }

  function resolveLeadSettings (entry, overrides, globalModeValue, globalDistanceValue) {
    const override = overrides[entry.id] || {}
    const globalMode = OVERCUT_MODES.indexOf(globalModeValue) >= 0 ? globalModeValue : 'none'
    let type = override.type || globalMode
    if (OVERCUT_MODES.indexOf(type) < 0) type = 'none'
    let length = override.length !== undefined && override.length !== null
      ? Number(override.length)
      : Number(globalDistanceValue)
    if (!Number.isFinite(length) || length < 0) length = 0
    // "On line" is only applicable to closed contours.
    if (!entry.closed && type === 'line') type = 'none'
    const overrideType = override.type || ''
    const overrideLength = override.length !== undefined && override.length !== null
      ? Number(override.length)
      : null
    if (type === 'none' || length <= 1e-9) {
      return { type: 'none', length: 0, overrideType: overrideType, overrideLength: overrideLength }
    }
    return { type: type, length: length, overrideType: overrideType, overrideLength: overrideLength }
  }

  function getEntryEndInfo (path, closed) {
    if (!path || !path.segments || !path.segments.length) return null
    const seg = closed ? path.segments[0] : path.segments[path.segments.length - 1]
    if (!seg) return null
    const inInfo = getSegmentInInfo(seg)
    const tangent = inInfo.tangent
      ? normalizeVector(inInfo.tangent.x, inInfo.tangent.y)
      : null
    if (!tangent) return null
    return {
      point: { x: seg.point.x, y: seg.point.y },
      tangent: tangent
    }
  }

  function getEntryStartInfo (path) {
    if (!path || !path.segments || !path.segments.length) return null
    const seg = path.segments[0]
    const outInfo = getSegmentOutInfo(seg)
    const tangent = outInfo.tangent
      ? normalizeVector(outInfo.tangent.x, outInfo.tangent.y)
      : null
    if (!tangent) return null
    return {
      point: { x: seg.point.x, y: seg.point.y },
      tangent: tangent
    }
  }

  function cloneSegData (seg) {
    const point = Array.isArray(seg.point)
      ? [seg.point[0], seg.point[1]]
      : [seg.point.x, seg.point.y]
    const handleIn = Array.isArray(seg.handleIn)
      ? [seg.handleIn[0], seg.handleIn[1]]
      : [seg.handleIn.x, seg.handleIn.y]
    const handleOut = Array.isArray(seg.handleOut)
      ? [seg.handleOut[0], seg.handleOut[1]]
      : [seg.handleOut.x, seg.handleOut.y]
    return { point: point, handleIn: handleIn, handleOut: handleOut }
  }

  function segmentsToPaperPath (segments, sourcePath, closed) {
    const p = geometryToPaperPath({ closed: !!closed, segments: segments })
    if (sourcePath) copyPathMetadata(sourcePath, p)
    return p
  }

  function sampleSegmentsPolyline (segments, step) {
    if (!segments || segments.length < 2) return []
    const p = geometryToPaperPath({ closed: false, segments: segments })
    return paperPathToPolyline(
      p,
      Math.max(0.1, Math.min(0.5, Number(step) || 0.1))
    )
  }

  function curveTimeForLength (curve, targetLength) {
    const total = Number(curve.length) || 0
    if (!(total > 1e-12)) return 0
    if (targetLength <= 0) return 0
    if (targetLength >= total) return 1
    let lo = 0
    let hi = 1
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      const len = Number(curve.getPartLength(0, mid)) || 0
      if (len < targetLength) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }

  function curveTimeForLengthFrom (curve, tStart, targetLength) {
    const total = Number(curve.getPartLength(tStart, 1)) || 0
    if (!(total > 1e-12)) return 1
    if (targetLength <= 0) return tStart
    if (targetLength >= total) return 1
    let lo = tStart
    let hi = 1
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      const len = Number(curve.getPartLength(tStart, mid)) || 0
      if (len < targetLength) lo = mid
      else hi = mid
    }
    return (lo + hi) / 2
  }

  // Extract an open path segment series from a closed path, starting at an
  // arc-length offset and following the original curve geometry for arcLength.
  function extractClosedPathArcGeometry (path, startOffset, arcLength) {
    if (!path || !path.closed) return null
    const segs = path.segments || []
    const curves = path.curves || []
    if (!segs.length || !curves.length) return null
    const totalLength = Number(path.getLength()) || 0
    const eps = Math.max(1e-4, totalLength * 1e-6)
    if (!(totalLength > eps) || !(arcLength > eps)) return null
    let offset = ((Number(startOffset) || 0) % totalLength + totalLength) % totalLength
    if (offset >= totalLength - eps) offset = 0

    let startCi = 0
    let startT = 0
    let cum = 0
    for (let ci = 0; ci < curves.length; ci++) {
      const clen = Number(curves[ci].length) || 0
      if (offset < cum + clen - eps || ci === curves.length - 1) {
        const local = Math.max(0, Math.min(clen, offset - cum))
        if (local <= eps) {
          startCi = ci
          startT = 0
        } else if (local >= clen - eps) {
          startCi = (ci + 1) % curves.length
          startT = 0
        } else {
          startCi = ci
          startT = curveTimeForLength(curves[ci], local)
        }
        break
      }
      cum += clen
    }

    const result = []
    let firstPiece = true
    let remaining = arcLength
    let ci = startCi
    let t0 = startT
    let guard = 0
    const maxPieces = curves.length * 3 + 16

    function addPiece (sub, currentCi, isFinal) {
      const s1 = sub.segment1
      const s2 = sub.segment2
      if (firstPiece) {
        result.push({
          point: [s1.point.x, s1.point.y],
          handleIn: [0, 0],
          handleOut: [s1.handleOut.x, s1.handleOut.y]
        })
        firstPiece = false
      } else {
        result[result.length - 1].handleOut = [s1.handleOut.x, s1.handleOut.y]
      }
      if (isFinal) {
        result.push({
          point: [s2.point.x, s2.point.y],
          handleIn: [s2.handleIn.x, s2.handleIn.y],
          handleOut: [0, 0]
        })
      } else {
        const nextSeg = segs[(currentCi + 1) % segs.length]
        result.push({
          point: [s2.point.x, s2.point.y],
          handleIn: [s2.handleIn.x, s2.handleIn.y],
          handleOut: [nextSeg.handleOut.x, nextSeg.handleOut.y]
        })
      }
    }

    while (remaining > eps && guard++ < maxPieces) {
      const curve = curves[ci]
      const clen = Number(curve.length) || 0
      if (!(clen > eps)) {
        ci = (ci + 1) % curves.length
        t0 = 0
        continue
      }
      const pieceLen = t0 <= eps ? clen : (Number(curve.getPartLength(t0, 1)) || 0)
      if (!(pieceLen > eps)) {
        ci = (ci + 1) % curves.length
        t0 = 0
        continue
      }
      if (remaining >= pieceLen - eps) {
        const sub = t0 <= eps ? curve : curve.getPart(t0, 1)
        remaining -= pieceLen
        const wasFinal = remaining <= eps
        addPiece(sub, ci, wasFinal)
        ci = (ci + 1) % curves.length
        t0 = 0
        if (wasFinal) break
      } else {
        const tEnd = t0 <= eps
          ? curveTimeForLength(curve, remaining)
          : curveTimeForLengthFrom(curve, t0, remaining)
        const sub = curve.getPart(t0, tEnd)
        addPiece(sub, ci, true)
        remaining = 0
        break
      }
    }
    if (result.length < 2) return null
    return result
  }

  function buildClosedExtendLeadIn (entry, length) {
    const path = entry.path
    const segs = path.segments || []
    if (!path.closed || !segs.length) return null
    const startInfo = getEntryStartInfo(path)
    if (!startInfo) return null
    const E = startInfo.point
    const tan = startInfo.tangent
    const S = { x: E.x - tan.x * length, y: E.y - tan.y * length }
    const outSegs = [{ point: [S.x, S.y], handleIn: [0, 0], handleOut: [0, 0] }]
    for (let i = 0; i < segs.length; i++) {
      const copy = cloneSegData(segs[i])
      if (i === 0) copy.handleIn = [0, 0]
      outSegs.push(copy)
    }
    const closeCopy = cloneSegData(segs[0])
    closeCopy.handleOut = [0, 0]
    outSegs.push(closeCopy)
    return {
      path: segmentsToPaperPath(outSegs, path, false),
      info: {
        type: 'extend',
        length: length,
        start: S,
        end: E,
        points: [[S.x, S.y], [E.x, E.y]]
      },
      length: length
    }
  }

  function buildOpenExtendLeadIn (entry, length) {
    const path = entry.path
    const segs = path.segments || []
    if (!segs.length) return null
    const startInfo = getEntryStartInfo(path)
    if (!startInfo) return null
    const E = startInfo.point
    const tan = startInfo.tangent
    const S = { x: E.x - tan.x * length, y: E.y - tan.y * length }
    const outSegs = [{ point: [S.x, S.y], handleIn: [0, 0], handleOut: [0, 0] }]
    for (let i = 0; i < segs.length; i++) {
      const copy = cloneSegData(segs[i])
      if (i === 0) copy.handleIn = [0, 0]
      outSegs.push(copy)
    }
    return {
      path: segmentsToPaperPath(outSegs, path, false),
      info: {
        type: 'extend',
        length: length,
        start: S,
        end: E,
        points: [[S.x, S.y], [E.x, E.y]]
      },
      length: length
    }
  }

  function buildClosedOnLineLeadIn (entry, length) {
    const path = entry.path
    if (!path.closed) return null
    const totalLength = Number(path.getLength()) || 0
    const leadLength = Math.min(Math.max(length, 0), totalLength)
    if (!(leadLength > 1e-9)) return null
    const startOffset = totalLength - leadLength
    const combined = extractClosedPathArcGeometry(path, startOffset, leadLength + totalLength)
    if (!combined) return null
    const leadSegs = extractClosedPathArcGeometry(path, startOffset, leadLength)
    const points = leadSegs ? sampleSegmentsPolyline(leadSegs, settings.precision) : []
    const startPt = combined[0].point
    const endPt = combined[combined.length - 1].point
    return {
      path: segmentsToPaperPath(combined, path, false),
      info: {
        type: 'line',
        length: leadLength,
        start: { x: startPt[0], y: startPt[1] },
        end: { x: endPt[0], y: endPt[1] },
        points: points
      },
      length: leadLength
    }
  }

  function buildClosedOnLineLeadOut (entry, length) {
    const path = entry.path
    if (!path.closed) return null
    const segs = path.segments || []
    const totalLength = Number(path.getLength()) || 0
    const tailLength = Math.min(Math.max(length, 0), totalLength)
    if (!(tailLength > 1e-9)) return null
    const combined = extractClosedPathArcGeometry(path, 0, totalLength + tailLength)
    if (!combined) return null
    const tailSegs = extractClosedPathArcGeometry(path, 0, tailLength)
    const points = tailSegs ? sampleSegmentsPolyline(tailSegs, settings.precision) : []
    const startPt = combined[0].point
    const endPt = combined[combined.length - 1].point
    return {
      path: segmentsToPaperPath(combined, path, false),
      info: {
        type: 'line',
        length: tailLength,
        start: { x: startPt[0], y: startPt[1] },
        end: { x: endPt[0], y: endPt[1] },
        points: points
      },
      length: tailLength
    }
  }

  function appendExtendTail (path, closed, direction, length, endInfo) {
    const segs = path.segments || []
    if (!segs.length) return null
    const outSegs = []
    for (let i = 0; i < segs.length; i++) outSegs.push(cloneSegData(segs[i]))
    if (closed) {
      const s0 = segs[0]
      outSegs.push({
        point: [s0.point.x, s0.point.y],
        handleIn: [s0.handleIn.x, s0.handleIn.y],
        handleOut: [0, 0]
      })
    } else {
      outSegs[outSegs.length - 1].handleOut = [0, 0]
    }
    outSegs.push({
      point: [
        endInfo.point.x + direction.x * length,
        endInfo.point.y + direction.y * length
      ],
      handleIn: [0, 0],
      handleOut: [0, 0]
    })
    return segmentsToPaperPath(outSegs, path, false)
  }

  function appendOnLineTailToOpen (entry, currentPath, length) {
    const basePath = entry.path
    if (!basePath || !basePath.closed) return null
    const totalLength = Number(basePath.getLength()) || 0
    const tailLength = Math.min(Math.max(length, 0), totalLength)
    if (!(tailLength > 1e-9)) return null
    const tailSegs = extractClosedPathArcGeometry(basePath, 0, tailLength)
    if (!tailSegs) return null
    const outSegs = []
    const currentSegs = currentPath.segments || []
    for (let i = 0; i < currentSegs.length; i++) outSegs.push(cloneSegData(currentSegs[i]))
    if (!outSegs.length) return null
    outSegs[outSegs.length - 1].handleOut = [
      tailSegs[0].handleOut[0],
      tailSegs[0].handleOut[1]
    ]
    for (let i = 1; i < tailSegs.length; i++) outSegs.push(cloneSegData(tailSegs[i]))
    const points = sampleSegmentsPolyline(tailSegs, settings.precision)
    const startPt = tailSegs[0].point
    const endPt = tailSegs[tailSegs.length - 1].point
    return {
      path: segmentsToPaperPath(outSegs, currentPath, false),
      info: {
        type: 'line',
        length: tailLength,
        start: { x: startPt[0], y: startPt[1] },
        end: { x: endPt[0], y: endPt[1] },
        points: points
      },
      length: tailLength
    }
  }

  function pivotPolylinesFromLeadInfo (info, knife) {
    if (!info || !info.points || info.points.length < 2) return []
    const pts = info.points
    const lines = []
    let current = []
    const splitAngle = Math.max(8, Number(settings.angle_threshold) || 0.5)
    function offsetPoint (pt, dir) {
      return [pt[0] + dir.x * knife, pt[1] + dir.y * knife]
    }
    function segDir (a, b) {
      return normalizeVector(b[0] - a[0], b[1] - a[1])
    }
    const firstDir = segDir(pts[0], pts[1])
    if (!firstDir) return []
    current.push(offsetPoint(pts[0], firstDir))
    for (let i = 1; i < pts.length; i++) {
      const incoming = segDir(pts[i - 1], pts[i])
      if (!incoming) continue
      if (i === pts.length - 1) {
        current.push(offsetPoint(pts[i], incoming))
        break
      }
      const outgoing = segDir(pts[i], pts[i + 1])
      if (!outgoing) continue
      const dot = Math.max(-1, Math.min(1, incoming.x * outgoing.x + incoming.y * outgoing.y))
      const angle = Math.acos(dot) * 180 / Math.PI
      if (angle >= splitAngle) {
        current.push(offsetPoint(pts[i], incoming))
        if (current.length >= 2) lines.push(current)
        current = [offsetPoint(pts[i], outgoing)]
      } else {
        const avg = normalizeVector(incoming.x + outgoing.x, incoming.y + outgoing.y) || incoming
        current.push(offsetPoint(pts[i], avg))
      }
    }
    if (current.length >= 2) lines.push(current)
    return lines
  }

  function computeLeadOverlayPolylines (leadResult) {
    const knife = Math.max(Number(settings.knife_size) || 0, 0)
    const result = { leadIns: [], leadOuts: [] }
    leadResult.leadIns.forEach(function (info) {
      if (!info) return
      const lines = pivotPolylinesFromLeadInfo(info, knife)
      lines.forEach(function (line) {
        if (line && line.length >= 2) result.leadIns.push(line)
      })
    })
    leadResult.leadOuts.forEach(function (info) {
      if (!info) return
      const lines = pivotPolylinesFromLeadInfo(info, knife)
      lines.forEach(function (line) {
        if (line && line.length >= 2) result.leadOuts.push(line)
      })
    })
    return result
  }

  function applyLeadOvers (orderedEntries, selections) {
    const knife = Math.max(Number(settings.knife_size) || 0, 0)
    const paths = []
    const leadIns = []
    const leadOuts = []
    const exitPivots = []
    const meta = []
    for (let i = 0; i < orderedEntries.length; i++) {
      const entry = orderedEntries[i]
      const leadInResolved = resolveLeadSettings(
        entry, pathLeadInOverrides, settings.leadin_mode, settings.leadin_distance
      )
      const leadOutResolved = resolveLeadSettings(
        entry, pathLeadOutOverrides, settings.overcut_mode, settings.overcut_distance
      )
      const selection = selections[i]
      let pathForDrag = entry.path
      let leadInInfo = null
      let leadOutInfo = null
      let exitPivot = selection
        ? { x: selection.exitPivot.x, y: selection.exitPivot.y }
        : null

      // Lead-in preparation.
      if (leadInResolved.type !== 'none' && entry.path && entry.path.segments && entry.path.segments.length) {
        if (leadInResolved.type === 'extend') {
          const r = entry.closed
            ? buildClosedExtendLeadIn(entry, leadInResolved.length)
            : buildOpenExtendLeadIn(entry, leadInResolved.length)
          if (r) {
            pathForDrag = r.path
            leadInInfo = r.info
          }
        } else if (leadInResolved.type === 'line' && entry.closed) {
          const r = buildClosedOnLineLeadIn(entry, leadInResolved.length)
          if (r) {
            pathForDrag = r.path
            leadInInfo = r.info
          }
        }
      }

      // Lead-out preparation on the current (possibly lead-in extended) path.
      if (leadOutResolved.type !== 'none' && pathForDrag && pathForDrag.segments && pathForDrag.segments.length) {
        if (leadOutResolved.type === 'extend') {
          const endInfo = getEntryEndInfo(pathForDrag, !!pathForDrag.closed)
          if (endInfo) {
            const dirUnit = normalizeVector(endInfo.tangent.x, endInfo.tangent.y)
            if (dirUnit) {
              const basePath = entry.path
              let newPath = null
              if (pathForDrag === basePath && basePath.closed) {
                newPath = appendExtendTail(basePath, true, dirUnit, leadOutResolved.length, endInfo)
              } else {
                newPath = appendExtendTail(pathForDrag, false, dirUnit, leadOutResolved.length, endInfo)
              }
              if (newPath) {
                pathForDrag = newPath
                const endPoint = {
                  x: endInfo.point.x + dirUnit.x * leadOutResolved.length,
                  y: endInfo.point.y + dirUnit.y * leadOutResolved.length
                }
                leadOutInfo = {
                  type: 'extend',
                  length: leadOutResolved.length,
                  start: { x: endInfo.point.x, y: endInfo.point.y },
                  end: endPoint,
                  points: [
                    [endInfo.point.x, endInfo.point.y],
                    [endPoint.x, endPoint.y]
                  ]
                }
              }
            }
          }
        } else if (leadOutResolved.type === 'line' && entry.closed) {
          let r = null
          if (pathForDrag === entry.path && pathForDrag.closed) {
            r = buildClosedOnLineLeadOut(entry, leadOutResolved.length)
          } else {
            r = appendOnLineTailToOpen(entry, pathForDrag, leadOutResolved.length)
          }
          if (r) {
            pathForDrag = r.path
            leadOutInfo = r.info
          }
        }
      }

      if (leadOutInfo) {
        const endPoint = leadOutInfo.end
        const lastSeg = pathForDrag.segments[pathForDrag.segments.length - 1]
        const inInfo = getSegmentInInfo(lastSeg)
        const endTan = inInfo.tangent
          ? normalizeVector(inInfo.tangent.x, inInfo.tangent.y)
          : null
        exitPivot = endTan
          ? { x: endPoint.x + endTan.x * knife, y: endPoint.y + endTan.y * knife }
          : { x: endPoint.x, y: endPoint.y }
      }

      paths.push(pathForDrag)
      leadIns.push(leadInInfo)
      leadOuts.push(leadOutInfo)
      exitPivots.push(exitPivot)
      meta.push({
        leadInType: leadInInfo ? leadInResolved.type : 'none',
        leadInLength: leadInInfo ? (leadInInfo.length || leadInResolved.length) : 0,
        leadInOverrideType: leadInResolved.overrideType,
        leadInOverrideLength: leadInResolved.overrideLength,
        leadOutType: leadOutInfo ? leadOutResolved.type : 'none',
        leadOutLength: leadOutInfo ? (leadOutInfo.length || leadOutResolved.length) : 0,
        leadOutOverrideType: leadOutResolved.overrideType,
        leadOutOverrideLength: leadOutResolved.overrideLength
      })
    }
    return {
      paths: paths,
      leadIns: leadIns,
      leadOuts: leadOuts,
      exitPivots: exitPivots,
      meta: meta
    }
  }

  function rebuild (strategy) {
    if (!paperReady || !project) return
    convertedPaths = []
    materialShape = null
    orderInfo = []
    currentEntryPaths = {}

    project.clear()
    if (project.layers && project.layers.length) {
      // project.clear() leaves no layers; create fresh ones below.
    }

    const W = source.materialWidth
    const H = source.materialHeight
    const lineWidth2d = Number(settings.line_width_2d) > 0
      ? Number(settings.line_width_2d)
      : DEFAULT_SETTINGS.line_width_2d

    backgroundLayer = new paper.Layer()
    backgroundLayer.name = 'background'
    project.addLayer(backgroundLayer)

    gridLayer = new paper.Layer()
    gridLayer.name = 'grid'
    project.addLayer(gridLayer)

    originLayer = new paper.Layer()
    originLayer.name = 'origin'
    project.addLayer(originLayer)

    ghostLayer = new paper.Layer()
    ghostLayer.name = 'original'
    project.addLayer(ghostLayer)

    alignLayer = new paper.Layer()
    alignLayer.name = 'alignment'
    project.addLayer(alignLayer)

    pathLayer = new paper.Layer()
    pathLayer.name = 'toolpath'
    project.addLayer(pathLayer)

    leadOutLayer = new paper.Layer()
    leadOutLayer.name = 'leadout'
    project.addLayer(leadOutLayer)

    arcLayer = new paper.Layer()
    arcLayer.name = 'arcs'
    project.addLayer(arcLayer)

    // --- background: material sheet --------------------------------------
    const matRect = new paper.Path.Rectangle({
      rectangle: new paper.Rectangle(0, 0, W, H),
      fillColor: '#ffffff',
      strokeColor: '#94a3b8',
      strokeWidth: 0.6,
      insert: false
    })
    materialShape = matRect
    backgroundLayer.addChild(matRect)

    // Subtle adaptive grid clipped visually to the sheet by bounds.
    const gridStep = W > 600 || H > 600 ? 50 : (W > 200 || H > 200 ? 20 : 10)
    const gridColor = new paper.Color(0.58, 0.64, 0.72, 0.35)
    for (let gx = gridStep; gx < W - 1e-6; gx += gridStep) {
      const line = new paper.Path.Line({
        from: [gx, 0],
        to: [gx, H],
        strokeColor: gridColor,
        strokeWidth: 0.25,
        insert: false
      })
      gridLayer.addChild(line)
    }
    for (let gy = gridStep; gy < H - 1e-6; gy += gridStep) {
      const line = new paper.Path.Line({
        from: [0, gy],
        to: [W, gy],
        strokeColor: gridColor,
        strokeWidth: 0.25,
        insert: false
      })
      gridLayer.addChild(line)
    }

    const originSize = Math.max(Math.min(W, H) * 0.025, 1.5)
    const origin = new paper.Path.Rectangle({
      rectangle: new paper.Rectangle(0, 0, originSize, originSize),
      fillColor: '#ef4444',
      strokeColor: '#b91c1c',
      strokeWidth: 0.35,
      insert: false
    })
    originLayer.addChild(origin)

    const initialAlignment = getInitialAlignment()
    if (initialAlignment.active) {
      const alignmentLine = new paper.Path.Line({
        from: [initialAlignment.start.x, initialAlignment.start.y],
        to: [initialAlignment.end.x, initialAlignment.end.y],
        strokeColor: '#16a34a',
        strokeWidth: lineWidth2d * 1.65,
        strokeCap: 'round',
        insert: false
      })
      alignLayer.addChild(alignmentLine)
    }

    // --- original artwork ghost + reference polylines for 3D simulation --
    let basePaths = source.paths
    if (settings.mirror) {
      basePaths = basePaths.map(function (g) { return mirrorGeometry(g, W) })
    }
    referencePolylines = basePaths.map(function (geom) {
      return geometryToPolyline(geom, 0.75)
    })
    if (settings.show_fills) drawArtworkFills(basePaths)
    if (settings.show_original) {
      basePaths.forEach(function (geom) {
        const p = geometryToPaperPath(geom)
        p.fillColor = null
        p.strokeColor = new paper.Color(0.45, 0.55, 0.7, 0.75)
        p.strokeWidth = 0.4
        p.strokeCap = 'round'
        p.strokeJoin = 'round'
        ghostLayer.addChild(p)
      })
    }

    // --- convert artwork to drag-knife paths ----------------------------
    const rawPaths = []
    basePaths.forEach(function (geom, index) {
      const p = geometryToPaperPath(geom)
      p.pathId = 'p' + index
      p.isBorder = false
      p.fillRgb = geom.fillRgb ? geom.fillRgb.slice() : null
      p.fillAlpha = Number.isFinite(geom.fillAlpha) ? geom.fillAlpha : 0
      p.fillRule = geom.fillRule || 'nonzero'
      p.groupId = geom.groupId || ''
      p.orderGroupId = geom.orderGroupId || ''
      p.hasFill = !!geom.hasFill
      rawPaths.push(p)
    })
    if (settings.cut_border) {
      const borderPath = geometryToPaperPath(borderGeometry(W, H))
      borderPath.pathId = 'border'
      borderPath.isBorder = true
      borderPath.fillRgb = null
      borderPath.fillAlpha = 0
      borderPath.fillRule = 'nonzero'
      borderPath.groupId = ''
      borderPath.orderGroupId = ''
      borderPath.hasFill = false
      rawPaths.push(borderPath)
    }

    // Apply explicit direction overrides. Closed contours are reversed in two
    // dimensions so every anchor candidate follows the requested winding;
    // open paths keep their geometry and restrict candidates below.
    rawPaths.forEach(function (p) {
      if (p.closed && getDirectionOverride(p.pathId) === true) p.reverse()
    })

    const pathList = rawPaths.filter(function (p) {
      return p.bounds.width > 1e-7 || p.bounds.height > 1e-7
    })

    if (initialAlignment.active) {
      initialKnifePosition = new paper.Point(initialAlignment.end.x, initialAlignment.end.y)
      initialKnifeTangent = new paper.Point(settings.knife_size, 0)
    } else {
      initialKnifePosition = new paper.Point(0, 0)
      initialKnifeTangent = null
    }

    // Build path metadata and candidate entry points from the fresh paths.
    const entries = pathList.map(function (p, naturalIndex) {
      return buildPathEntry(p, naturalIndex)
    })

    let optimizationObjective = null
    if (strategy && typeof strategy === 'object') {
      const optimizerOptions = normalizeOptimizerOptions(strategy)
      pathOrder = computeOptimizedOrder(entries, optimizerOptions)
      orderLabel = 'Optimized'
      optimizationObjective = {
        travel: optimizerOptions.travel,
        swivel: optimizerOptions.swivel
      }
    } else if (strategy) {
      if (strategy === 'inner-first') computeContainment(entries)
      pathOrder = computeStrategyOrder(strategy, entries)
      orderLabel = strategy === 'default' ? 'Auto' : (STRATEGY_LABELS[strategy] || 'Custom')
    }

    const orderedEntries = resolveOrderedEntries(entries)
    const selection = assignEntryPoints(orderedEntries, optimizationObjective)
    currentEntryPaths = {}
    orderedEntries.forEach(function (entry) {
      currentEntryPaths[entry.id] = entry.path
    })
    const leadResult = applyLeadOvers(orderedEntries, selection.selections)
    const orderedPaths = leadResult.paths
    solverPolylines = orderedPaths.map(function (p) {
      return paperPathToPolyline(p, 0.75)
    })
    leadOverlayPolylines = computeLeadOverlayPolylines(leadResult)

    function entryOutVector (path) {
      if (!path || !path.segments || !path.segments.length) return null
      const outInfo = getSegmentOutInfo(path.segments[0])
      if (!outInfo.tangent) return null
      const unit = normalizeVector(outInfo.tangent.x, outInfo.tangent.y)
      return unit ? { x: unit.x, y: unit.y } : null
    }

    function entryInVector (path) {
      if (!path || !path.segments || !path.segments.length) return null
      // A closed path ends at its first segment point; its final incoming
      // tangent is the incoming tangent at that segment. For open paths
      // (including lead-in/lead-out extended paths) the end is the last segment.
      const seg = path.closed
        ? path.segments[0]
        : path.segments[path.segments.length - 1]
      const inInfo = getSegmentInInfo(seg)
      if (!inInfo.tangent) return null
      const unit = normalizeVector(inInfo.tangent.x, inInfo.tangent.y)
      return unit ? { x: unit.x, y: unit.y } : null
    }

    const finalTangents = orderedPaths.map(function (p) {
      return { inTangent: entryOutVector(p), outTangent: entryInVector(p) }
    })

    let dragknifePath = createDragknifePathFromList(orderedPaths)
    dragknifePath = adjustDragKnifeAngle(dragknifePath)
    convertedPaths = dragknifePath

    orderInfo = orderedEntries.map(function (entry, idx) {
      const chosen = selection.selections[idx]
      const leadMeta = leadResult.meta[idx] || {}
      let entryOffsetOverride = null
      if (entry.closed) {
        const rawOverride = pathEntryOffsets[entry.id]
        if (rawOverride !== undefined && rawOverride !== null && Number.isFinite(Number(rawOverride))) {
          const total = Number(entry.length) || 0
          entryOffsetOverride = total > 1e-9
            ? ((Number(rawOverride) % total) + total) % total
            : Number(rawOverride)
        }
      }
      const directionOverride = getDirectionOverride(entry.id)
      const tangentPair = finalTangents[idx] || {}
      return {
        id: entry.id,
        index: idx + 1,
        label: entry.isBorder ? 'Material border' : ('Path ' + (idx + 1)),
        closed: entry.closed,
        isBorder: entry.isBorder,
        length: entry.length,
        hasArea: entry.hasArea,
        reversed: entry.closed ? directionOverride === true : !!(chosen && chosen.reverse),
        directionOverride: directionOverride,
        entryArc: chosen && chosen.arcOffset !== undefined && chosen.arcOffset !== null
          ? chosen.arcOffset
          : null,
        entryOffsetOverride: entryOffsetOverride,
        inTangent: tangentPair.inTangent || chosen.tangent || { x: 1, y: 0 },
        outTangent: tangentPair.outTangent || chosen.tangent || { x: 1, y: 0 },
        leadInType: leadMeta.leadInType || 'none',
        leadInLength: leadMeta.leadInLength || 0,
        leadInOverrideType: leadMeta.leadInOverrideType || '',
        leadInOverrideLength: leadMeta.leadInOverrideLength === undefined
          ? null
          : leadMeta.leadInOverrideLength,
        leadOutType: leadMeta.leadOutType || 'none',
        leadOutLength: leadMeta.leadOutLength || 0,
        leadOutOverrideType: leadMeta.leadOutOverrideType || '',
        leadOutOverrideLength: leadMeta.leadOutOverrideLength === undefined
          ? null
          : leadMeta.leadOutOverrideLength,
        entry: { x: chosen.point.x, y: chosen.point.y },
        entryTangent: { x: chosen.tangent.x, y: chosen.tangent.y }
      }
    })

    // Draw actual blade-tip lead-in / lead-out overlays.
    function drawLeadOverlay (info, color) {
      if (!info) return
      const pts = info.points && info.points.length >= 2
        ? info.points
        : [[info.start.x, info.start.y], [info.end.x, info.end.y]]
      const overlay = new paper.Path({
        insert: false,
        strokeColor: color,
        strokeWidth: lineWidth2d * 2.2,
        strokeCap: 'round',
        strokeJoin: 'round'
      })
      for (let k = 0; k < pts.length; k++) {
        const pt = pts[k]
        if (k === 0) overlay.moveTo([pt[0], pt[1]])
        else overlay.lineTo([pt[0], pt[1]])
      }
      leadOutLayer.addChild(overlay)
    }
    leadResult.leadIns.forEach(function (info) { drawLeadOverlay(info, '#a78bfa') })
    leadResult.leadOuts.forEach(function (info) { drawLeadOverlay(info, '#14b8a6') })

    // Draw toolpaths.
    dragknifePath.forEach(function (p) {
      const display = p.clone({ insert: false })
      display.strokeColor = '#1d4ed8'
      display.strokeWidth = lineWidth2d
      display.strokeCap = 'round'
      display.strokeJoin = 'round'
      display.fillColor = null
      pathLayer.addChild(display)

      // Highlight rotation arcs. Paper.js splits arcs wider than 90 degrees
      // into multiple curves; highlight every piece of the swivel arc.
      const curves = p.curves
      for (let i = 0; i < curves.length; i++) {
        const curve = curves[i]
        if (curve.isArc || curve.isArcPart) {
          const arc = new paper.Path({
            insert: false,
            segments: [
              new paper.Segment(curve.segment1.point.clone(), curve.segment1.handleIn.clone(), curve.segment1.handleOut.clone()),
              new paper.Segment(curve.segment2.point.clone(), curve.segment2.handleIn.clone(), curve.segment2.handleOut.clone())
            ],
            strokeColor: '#ea580c',
            strokeWidth: lineWidth2d,
            strokeCap: 'round'
          })
          arcLayer.addChild(arc)
        }
      }
    })

    // --- generate G-code ------------------------------------------------
    gcode = generateGcode(project, W, H)

    // --- stats ----------------------------------------------------------
    let toolpathLength = 0
    for (let i = 0; i < convertedPaths.length; i++) {
      const path = convertedPaths[i]
      for (let c = 0; c < path.curves.length; c++) {
        toolpathLength += path.curves[c].length || 0
      }
    }
    const lines = gcode ? gcode.split(/\r?\n/).length : 0
    const feed = Math.max(settings.feed_rate, 1)
    let actualTravel = 0
    let prevExit = { x: initialKnifePosition.x, y: initialKnifePosition.y }
    const knifeSizeForTravel = Math.max(Number(settings.knife_size) || 0, 0)
    for (let i = 0; i < orderedPaths.length; i++) {
      const path = orderedPaths[i]
      let startPivot = null
      if (path && path.segments && path.segments.length && path.curves && path.curves.length) {
        const tan = path.curves[0].getTangentAtTime(0)
        const unit = normalizeVector(tan.x, tan.y)
        if (unit) {
          const pt = path.segments[0].point
          startPivot = {
            x: pt.x + unit.x * knifeSizeForTravel,
            y: pt.y + unit.y * knifeSizeForTravel
          }
        }
      }
      if (startPivot) {
        actualTravel += Math.hypot(startPivot.x - prevExit.x, startPivot.y - prevExit.y)
      }
      const exit = leadResult.exitPivots[i]
      if (exit) prevExit = exit
    }
    stats = {
      width: W,
      height: H,
      pathCount: convertedPaths.length,
      gcodeLines: lines,
      toolpathLength: toolpathLength,
      estimatedMinutes: toolpathLength / feed,
      travelDistance: actualTravel
    }

    renderOrderLabels()
    paper.view.update()
    emitChange()
  }

  // ---------------------------------------------------------------------
  // Drag-knife path algorithm (ported from the original converter)
  // ---------------------------------------------------------------------

  const STRATEGY_LABELS = {
    'inner-first': 'Inner first',
    optimize: 'Optimized',
    'inner-optimize': 'Inner + optimized'
  }

  function defaultCompare (a, b) {
    const aClockwise = a.clockwise
    const bClockwise = b.clockwise
    if (aClockwise === true) {
      if (bClockwise === false) return 1
    } else if (bClockwise === true) {
      return -1
    }
    const diff = a.area - b.area
    if (Math.abs(diff) > 1e-9) return diff
    return a.naturalIndex - b.naturalIndex
  }

  function innerFirstCompare (a, b) {
    if (a.isBorder !== b.isBorder) return a.isBorder ? 1 : -1
    if (a.depth !== b.depth) return b.depth - a.depth
    const diff = defaultCompare(a, b)
    return diff !== 0 ? diff : a.naturalIndex - b.naturalIndex
  }

  function buildPathEntry (path, naturalIndex) {
    const id = path.pathId || ('p' + naturalIndex)
    const isBorder = !!path.isBorder
    const closed = !!path.closed
    const bounds = path.bounds
    const entry = {
      id: id,
      path: path,
      naturalIndex: naturalIndex,
      closed: closed,
      isBorder: isBorder,
      orderGroupId: path.orderGroupId || '',
      label: isBorder ? 'Material border' : ('Path ' + (parseInt(id.replace(/^p/, ''), 10) + 1)),
      length: path.getLength(),
      hasArea: !!path.hasFill && closed,
      bounds: {
        left: bounds.left,
        top: bounds.top,
        right: bounds.right,
        bottom: bounds.bottom,
        width: bounds.width,
        height: bounds.height,
        area: bounds.area
      },
      area: bounds.area,
      clockwise: !!path.clockwise,
      depth: 0,
      containsIds: [],
      candidates: []
    }
    entry.candidates = buildEntryCandidates(entry)
    return entry
  }

  function closedPathArcLocation (path, arcOffset) {
    const curves = (path && path.curves) || []
    const total = Number(path && path.getLength()) || 0
    if (!(total > 1e-9) || !curves.length) return null
    let off = ((Number(arcOffset) || 0) % total + total) % total
    if (off >= total - 1e-9) off = 0
    let cum = 0
    for (let i = 0; i < curves.length; i++) {
      const clen = Number(curves[i].length) || 0
      if (!(clen > 1e-12)) continue
      if (off < cum + clen - 1e-9 || i === curves.length - 1) {
        const local = Math.max(0, Math.min(clen, off - cum))
        let t = 0
        if (local >= clen - 1e-9) t = 1
        else if (local > 1e-9) t = curveTimeForLength(curves[i], local)
        const pt = curves[i].getPointAtTime(t)
        const tan = curves[i].getTangentAtTime(t)
        const unit = normalizeVector(tan.x, tan.y) || { x: 1, y: 0 }
        return {
          point: { x: pt.x, y: pt.y },
          tangent: { x: unit.x, y: unit.y }
        }
      }
      cum += clen
    }
    return null
  }

  function buildEntryCandidates (entry) {
    const path = entry.path
    const offset = Number(settings.knife_size) || 0
    const knife = Math.max(offset, 0)
    const candidates = []
    const segs = path.segments || []
    const closed = !!entry.closed
    const curves = path.curves || []
    const totalLength = closed ? (Number(path.getLength()) || 0) : 0
    const prefix = [0]
    for (let i = 0; i < curves.length; i++) {
      prefix.push(prefix[i] + (Number(curves[i].length) || 0))
    }
    const leadInResolved = resolveLeadSettings(
      entry, pathLeadInOverrides, settings.leadin_mode, settings.leadin_distance
    )
    const leadOutResolved = resolveLeadSettings(
      entry, pathLeadOutOverrides, settings.overcut_mode, settings.overcut_distance
    )

    function finalizeCandidate (cand, entryArc) {
      const rawStartPoint = { x: cand.point.x, y: cand.point.y }
      const rawStartTan = { x: cand.tangent.x, y: cand.tangent.y }
      const rawExitPoint = { x: cand.exitPoint.x, y: cand.exitPoint.y }
      const rawExitTan = { x: cand.exitTangent.x, y: cand.exitTangent.y }
      let effStart = { x: rawStartPoint.x, y: rawStartPoint.y }
      let effStartTan = { x: rawStartTan.x, y: rawStartTan.y }
      let effExit = { x: rawExitPoint.x, y: rawExitPoint.y }
      let effExitTan = { x: rawExitTan.x, y: rawExitTan.y }

      if (!settings.reduce_swivel) {
        cand.leadStartPoint = effStart
        cand.leadStartTangent = effStartTan
        cand.leadStartPivot = { x: cand.startPivot.x, y: cand.startPivot.y }
        cand.leadExitPoint = effExit
        cand.leadExitTangent = effExitTan
        cand.leadExitPivot = { x: cand.exitPivot.x, y: cand.exitPivot.y }
        candidates.push(cand)
        return
      }

      if (leadInResolved.type === 'extend' && leadInResolved.length > 0) {
        effStart = {
          x: rawStartPoint.x - rawStartTan.x * leadInResolved.length,
          y: rawStartPoint.y - rawStartTan.y * leadInResolved.length
        }
      } else if (leadInResolved.type === 'line' && closed && totalLength > 1e-9) {
        const leadLen = Math.min(leadInResolved.length, totalLength)
        const loc = closedPathArcLocation(path, entryArc - leadLen)
        if (loc) {
          effStart = loc.point
          effStartTan = loc.tangent
        }
      }

      if (leadOutResolved.type === 'extend' && leadOutResolved.length > 0) {
        effExit = {
          x: rawExitPoint.x + rawExitTan.x * leadOutResolved.length,
          y: rawExitPoint.y + rawExitTan.y * leadOutResolved.length
        }
      } else if (leadOutResolved.type === 'line' && closed && totalLength > 1e-9) {
        const tailLen = Math.min(leadOutResolved.length, totalLength)
        const loc = closedPathArcLocation(path, entryArc + tailLen)
        if (loc) {
          effExit = loc.point
          effExitTan = loc.tangent
        }
      }

      cand.leadStartPoint = effStart
      cand.leadStartTangent = effStartTan
      cand.leadStartPivot = {
        x: effStart.x + effStartTan.x * knife,
        y: effStart.y + effStartTan.y * knife
      }
      cand.leadExitPoint = effExit
      cand.leadExitTangent = effExitTan
      cand.leadExitPivot = {
        x: effExit.x + effExitTan.x * knife,
        y: effExit.y + effExitTan.y * knife
      }
      candidates.push(cand)
    }

    function addClosedAnchorCandidate (i, manual) {
      const seg = segs[i]
      if (!seg) return
      const outInfo = getSegmentOutInfo(seg)
      const inInfo = getSegmentInInfo(seg)
      if (!outInfo.tangent || !inInfo.tangent) return
      const startTan = outInfo.tangent
      const exitTan = inInfo.tangent
      const arcPos = prefix[i] || 0
      finalizeCandidate({
        index: i,
        rotateIndex: i,
        arcOffset: arcPos,
        manual: !!manual,
        reverse: false,
        point: { x: seg.point.x, y: seg.point.y },
        tangent: { x: startTan.x, y: startTan.y },
        exitPoint: { x: seg.point.x, y: seg.point.y },
        exitTangent: { x: exitTan.x, y: exitTan.y },
        startPivot: { x: seg.point.x + startTan.x * offset, y: seg.point.y + startTan.y * offset },
        exitPivot: { x: seg.point.x + exitTan.x * offset, y: seg.point.y + exitTan.y * offset }
      }, arcPos)
    }

    function addClosedArcCandidate (curveIndex, localDist, arcPos) {
      const curve = curves[curveIndex]
      if (!curve) return
      const clen = Number(curve.length) || 0
      if (!(clen > 1e-9)) return
      const t = curveTimeForLength(curve, localDist)
      if (!(t > 1e-9 && t < 1 - 1e-9)) return
      const pt = curve.getPointAtTime(t)
      const tanRaw = curve.getTangentAtTime(t)
      const tan = normalizeVector(tanRaw.x, tanRaw.y)
      if (!tan) return
      finalizeCandidate({
        index: curveIndex,
        curveIndex: curveIndex,
        splitCurveIndex: curveIndex,
        splitTime: t,
        rotateIndex: curveIndex + 1,
        arcOffset: arcPos,
        manual: false,
        reverse: false,
        point: { x: pt.x, y: pt.y },
        tangent: { x: tan.x, y: tan.y },
        exitPoint: { x: pt.x, y: pt.y },
        exitTangent: { x: tan.x, y: tan.y },
        startPivot: { x: pt.x + tan.x * offset, y: pt.y + tan.y * offset },
        exitPivot: { x: pt.x + tan.x * offset, y: pt.y + tan.y * offset }
      }, arcPos)
    }

    if (closed) {
      const manualRaw = pathEntryOffsets[entry.id]
      const hasManual = manualRaw !== undefined && manualRaw !== null &&
        Number.isFinite(Number(manualRaw))
      if (hasManual && totalLength > 1e-9) {
        const manualOffset = ((Number(manualRaw) % totalLength) + totalLength) % totalLength
        let matchedAnchor = -1
        for (let i = 0; i < segs.length; i++) {
          if (Math.abs((prefix[i] || 0) - manualOffset) <= 1e-5) {
            matchedAnchor = i
            break
          }
        }
        if (matchedAnchor >= 0) {
          addClosedAnchorCandidate(matchedAnchor, true)
        } else {
          let ci = curves.length - 1
          for (let i = 0; i < curves.length; i++) {
            const end = prefix[i + 1] || 0
            if (manualOffset < end - 1e-6) {
              ci = i
              break
            }
          }
          const local = manualOffset - (prefix[ci] || 0)
          addClosedArcCandidate(ci, local, manualOffset)
        }
      } else if (settings.optimize_start) {
        // A closed contour can start at any segment anchor (corner/curve join).
        for (let i = 0; i < segs.length; i++) addClosedAnchorCandidate(i, false)
        // With swivel-aware selection, also allow sliding the entry point
        // continuously along edges and curves to align the blade direction.
        if (settings.reduce_swivel && totalLength > 1e-9) {
          const sampleStep = Math.max(0.5, totalLength / 64)
          for (let ci = 0; ci < curves.length; ci++) {
            const clen = Number(curves[ci].length) || 0
            if (!(clen > 1e-9)) continue
            const n = Math.max(1, Math.min(48, Math.ceil(clen / sampleStep)))
            for (let j = 1; j < n; j++) {
              const local = clen * j / n
              addClosedArcCandidate(ci, local, (prefix[ci] || 0) + local)
            }
          }
        }
      } else if (segs.length) {
        // Start-point optimization disabled: keep the original first segment.
        addClosedAnchorCandidate(0, false)
      }
    } else if (segs.length) {
      // An open path can be cut from either endpoint (forward or reversed).
      // An explicit direction override restricts it to that orientation.
      const directionOverride = getDirectionOverride(entry.id)
      const first = segs[0]
      const last = segs[segs.length - 1]
      const outFirst = getSegmentOutInfo(first).tangent
      const inLast = getSegmentInInfo(last).tangent
      if (outFirst && inLast) {
        if (directionOverride !== true) {
          finalizeCandidate({
            index: 0,
            reverse: false,
            point: { x: first.point.x, y: first.point.y },
            tangent: { x: outFirst.x, y: outFirst.y },
            exitPoint: { x: last.point.x, y: last.point.y },
            exitTangent: { x: inLast.x, y: inLast.y },
            startPivot: { x: first.point.x + outFirst.x * offset, y: first.point.y + outFirst.y * offset },
            exitPivot: { x: last.point.x + inLast.x * offset, y: last.point.y + inLast.y * offset }
          }, 0)
        }
        if (directionOverride === true ||
            (directionOverride !== false && settings.optimize_direction)) {
          const revStartTan = { x: -inLast.x, y: -inLast.y }
          const revExitTan = { x: -outFirst.x, y: -outFirst.y }
          finalizeCandidate({
            index: segs.length - 1,
            reverse: true,
            point: { x: last.point.x, y: last.point.y },
            tangent: revStartTan,
            exitPoint: { x: first.point.x, y: first.point.y },
            exitTangent: revExitTan,
            startPivot: { x: last.point.x + revStartTan.x * offset, y: last.point.y + revStartTan.y * offset },
            exitPivot: { x: first.point.x + revExitTan.x * offset, y: first.point.y + revExitTan.y * offset }
          }, 0)
        }
      }
    }

    if (!candidates.length) {
      const center = path.bounds.center
      const point = { x: center.x, y: center.y }
      finalizeCandidate({
        index: 0,
        reverse: false,
        point: point,
        tangent: { x: 1, y: 0 },
        exitPoint: point,
        exitTangent: { x: 1, y: 0 },
        startPivot: point,
        exitPivot: point
      }, 0)
    }
    return candidates
  }

  function getInitialEntryTangent () {
    if (initialKnifeTangent) {
      const unit = normalizeVector(initialKnifeTangent.x, initialKnifeTangent.y)
      if (unit) return unit
    }
    return null
  }

  function candidateMovement (cand, prevExit, prevTangent, swivelEnabled) {
    const startPoint = cand.leadStartPoint || cand.point
    const startTan = cand.leadStartTangent || cand.tangent
    const startPivot = cand.leadStartPivot || cand.startPivot
    const directTravel = Math.hypot(startPivot.x - prevExit.x, startPivot.y - prevExit.y)
    if (!swivelEnabled || !prevTangent) {
      return { travel: directTravel, swivel: 0 }
    }
    const dot = Math.max(-1, Math.min(1,
      prevTangent.x * startTan.x + prevTangent.y * startTan.y))
    const angle = Math.acos(dot)
    const knife = Math.max(Number(settings.knife_size) || 0, 0)
    const thresholdRad = Math.max(0, Number(settings.angle_threshold) || 0) * Math.PI / 180
    // Between paths the blade rotates around the next path start point at
    // radius knife_size. This uses the actual start point/tangent after any
    // configured lead-in. When a rotation arc is active the rapid move targets
    // the arc start (start point + previous tangent * knife_size), then the
    // arc adds knife_size * angle of pivot movement.
    if (knife > 1e-9 && angle >= thresholdRad - 1e-12) {
      const arcStartX = startPoint.x + prevTangent.x * knife
      const arcStartY = startPoint.y + prevTangent.y * knife
      const rapid = Math.hypot(arcStartX - prevExit.x, arcStartY - prevExit.y)
      return { travel: rapid, swivel: knife * angle }
    }
    return { travel: directTravel, swivel: 0 }
  }

  function entryCandidateCost (cand, prevExit, prevTangent, objective) {
    const obj = objective || {
      travel: true,
      swivel: !!settings.reduce_swivel
    }
    const movement = candidateMovement(cand, prevExit, prevTangent, !!obj.swivel)
    let cost = 0
    if (obj.travel) cost += movement.travel
    if (obj.swivel) cost += movement.swivel
    return cost
  }

  function candidateCursorExit (cand) {
    if (!cand) return null
    return settings.reduce_swivel
      ? (cand.leadExitPivot || cand.exitPivot)
      : cand.exitPivot
  }

  function candidateCursorTangent (cand) {
    if (!cand) return null
    return settings.reduce_swivel
      ? (cand.leadExitTangent || cand.exitTangent)
      : cand.exitTangent
  }

  function bestCandidate (candidates, prevExit, prevTangent, objective) {
    let best = null
    let bestCost = Infinity
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i]
      const cost = entryCandidateCost(cand, prevExit, prevTangent, objective)
      if (cost < bestCost - 1e-9) {
        best = cand
        bestCost = cost
      }
    }
    return { cand: best, dist: best === null ? 0 : bestCost }
  }

  function computeContainment (entries) {
    const closed = entries.filter(function (e) { return e.closed })
    entries.forEach(function (e) {
      e.depth = 0
      e.containsIds = []
    })
    for (let i = 0; i < closed.length; i++) {
      const inner = closed[i]
      if (inner.isBorder) continue
      const sample = inner.path.segments && inner.path.segments.length
        ? inner.path.segments[0].point
        : inner.path.bounds.center
      for (let j = 0; j < closed.length; j++) {
        const outer = closed[j]
        if (outer === inner || outer.isBorder) continue
        if (!rectContainsRect(outer.bounds, inner.bounds, 1e-4)) continue
        // Ignore duplicate contours with identical bounds.
        if (rectContainsRect(inner.bounds, outer.bounds, 1e-4)) continue
        if (!outer.path.contains(sample)) continue
        inner.depth++
        outer.containsIds.push(inner.id)
      }
    }
    for (let k = 0; k < entries.length; k++) {
      const entry = entries[k]
      if (!entry.isBorder) continue
      entry.depth = 0
      entry.containsIds = entries.filter(function (e) { return e !== entry }).map(function (e) { return e.id })
      break
    }
  }

  function rotatePathStart (path, index) {
    if (!path || !path.closed || !index || index <= 0) return
    const segmentsAll = path.segments
    if (index >= segmentsAll.length) return
    const segmentsA = segmentsAll.slice(0, index)
    const segmentsB = segmentsAll.slice(index)
    path.removeSegments()
    path.addSegments(segmentsB)
    path.addSegments(segmentsA)
  }

  function applyEntryChoice (entry, candidate) {
    if (!entry || !candidate) return
    if (entry.closed) {
      if (candidate.splitCurveIndex !== undefined && candidate.splitCurveIndex !== null &&
          candidate.splitTime > 1e-9 && candidate.splitTime < 1 - 1e-9) {
        const curve = entry.path.curves[candidate.splitCurveIndex]
        if (curve) {
          curve.divideAtTime(candidate.splitTime)
          const idx = candidate.rotateIndex !== undefined
            ? candidate.rotateIndex
            : candidate.splitCurveIndex + 1
          rotatePathStart(entry.path, idx)
          return
        }
      }
      const idx = candidate.rotateIndex !== undefined ? candidate.rotateIndex : candidate.index
      if (idx > 0) rotatePathStart(entry.path, idx)
    } else if (candidate.reverse) {
      entry.path.reverse()
    }
  }

  function orderCost (ids, itemById, initialPos, objective) {
    let cursor = initialPos
    let cursorTangent = getInitialEntryTangent()
    let total = 0
    for (let i = 0; i < ids.length; i++) {
      const item = itemById[ids[i]]
      if (!item) continue
      const pick = bestCandidate(item.candidates || [], cursor, cursorTangent, objective)
      if (pick.cand) {
        total += pick.dist
        cursor = candidateCursorExit(pick.cand) || cursor
        cursorTangent = candidateCursorTangent(pick.cand) || cursorTangent
      }
    }
    return total
  }

  function orderRespectsGroups (ids, itemById) {
    const seen = {}
    let previous = ''
    for (let i = 0; i < ids.length; i++) {
      const item = itemById[ids[i]]
      if (!item) return false
      const groupId = item.groupId || ''
      if (!groupId) {
        previous = ''
        continue
      }
      if (groupId !== previous) {
        if (seen[groupId]) return false
        seen[groupId] = true
        previous = groupId
      }
    }
    return true
  }

  function isValidRelocationOrder (ids, itemById, options) {
    const position = {}
    let borderCount = 0
    for (let i = 0; i < ids.length; i++) {
      const item = itemById[ids[i]]
      if (!item) return false
      position[ids[i]] = i
      if (item.entry.isBorder) borderCount++
    }
    if (borderCount > 1) return false
    // Border must stay after all artwork paths when requested.
    if (options.borderLast && borderCount === 1) {
      for (let k = 0; k < ids.length; k++) {
        if (itemById[ids[k]].entry.isBorder && k !== ids.length - 1) return false
      }
    }
    if (options.innerFirst) {
      for (let i = 0; i < ids.length; i++) {
        const item = itemById[ids[i]]
        if (!item || item.entry.isBorder) continue
        for (let c = 0; c < item.containsIds.length; c++) {
          const childPos = position[item.containsIds[c]]
          if (childPos !== undefined && childPos > i) return false
        }
      }
    }
    if (options.groups && !orderRespectsGroups(ids, itemById)) return false
    return true
  }

  function improveOrderByRelocation (ids, itemById, options, objective) {
    const initialPos = { x: initialKnifePosition.x, y: initialKnifePosition.y }
    let current = ids.slice()
    let bestCost = orderCost(current, itemById, initialPos, objective)
    for (let round = 0; round < 3; round++) {
      let improved = false
      const blocks = []
      let cursor = 0
      while (cursor < current.length) {
        let end = cursor + 1
        const item = itemById[current[cursor]]
        const groupId = options.groups && item ? (item.groupId || '') : ''
        if (groupId) {
          while (end < current.length) {
            const next = itemById[current[end]]
            if (!next || (next.groupId || '') !== groupId) break
            end++
          }
        }
        blocks.push({ start: cursor, end: end })
        cursor = end
      }
      for (let b = 0; b < blocks.length; b++) {
        const block = blocks[b]
        const moving = current.slice(block.start, block.end)
        const without = current.slice(0, block.start).concat(current.slice(block.end))
        let bestTrial = null
        let bestTrialCost = bestCost
        for (let pos = 0; pos <= without.length; pos++) {
          if (pos === block.start) continue
          const trial = without.slice(0, pos).concat(moving, without.slice(pos))
          if (!isValidRelocationOrder(trial, itemById, options)) continue
          const cost = orderCost(trial, itemById, initialPos, objective)
          if (cost < bestTrialCost - 1e-6) {
            bestTrial = trial
            bestTrialCost = cost
          }
        }
        if (bestTrial) {
          current = bestTrial
          bestCost = bestTrialCost
          improved = true
          break
        }
      }
      if (!improved) break
    }
    return current
  }

  function normalizeOptimizerOptions (rawOptions) {
    return {
      travel: !rawOptions || rawOptions.travel !== false,
      swivel: !!(rawOptions && rawOptions.swivel),
      innerFirst: !!(rawOptions && rawOptions.innerFirst),
      groups: !!(rawOptions && rawOptions.groups),
      borderLast: !rawOptions || rawOptions.borderLast !== false
    }
  }

  function computeOptimizedOrder (entries, rawOptions) {
    if (!entries.length) return []
    const options = normalizeOptimizerOptions(rawOptions)
    const objective = { travel: options.travel, swivel: options.swivel }
    if (options.innerFirst) computeContainment(entries)

    const baseCompare = options.innerFirst ? innerFirstCompare : defaultCompare
    const baseSorted = entries.slice().sort(baseCompare)
    const baseRank = {}
    baseSorted.forEach(function (entry, idx) { baseRank[entry.id] = idx })

    const itemById = {}
    const items = entries.map(function (entry) {
      const item = {
        entry: entry,
        candidates: entry.candidates,
        containsIds: entry.containsIds || [],
        groupId: entry.orderGroupId || '',
        naturalIndex: entry.naturalIndex,
        baseRank: baseRank[entry.id] !== undefined ? baseRank[entry.id] : entry.naturalIndex
      }
      itemById[entry.id] = item
      return item
    })

    const remaining = items.slice()
    const remainingSet = {}
    items.forEach(function (it) { remainingSet[it.entry.id] = true })
    const cursor = { x: initialKnifePosition.x, y: initialKnifePosition.y }
    let cursorTangent = getInitialEntryTangent()
    let ids = []
    let activeGroupId = null

    function groupHasPendingExternalChild (groupId) {
      if (!groupId) return false
      for (let g = 0; g < remaining.length; g++) {
        const item = remaining[g]
        if (item.groupId !== groupId) continue
        for (let k = 0; k < item.containsIds.length; k++) {
          const childId = item.containsIds[k]
          const childItem = itemById[childId]
          if (!childItem || childItem.groupId === groupId) continue
          if (remainingSet[childId]) return true
        }
      }
      return false
    }

    while (remaining.length) {
      let available = remaining
      if (options.innerFirst) {
        const filtered = remaining.filter(function (item) {
          if (item.entry.isBorder) {
            return !options.borderLast || remaining.length === 1
          }
          for (let k = 0; k < item.containsIds.length; k++) {
            if (remainingSet[item.containsIds[k]]) return false
          }
          return true
        })
        if (filtered.length) available = filtered
      }
      if (options.borderLast) {
        const nonBorder = available.filter(function (item) { return !item.entry.isBorder })
        if (nonBorder.length) available = nonBorder
      }
      if (options.groups && options.innerFirst && !activeGroupId) {
        const ready = available.filter(function (item) {
          return !groupHasPendingExternalChild(item.groupId)
        })
        if (ready.length) available = ready
      }
      if (options.groups && activeGroupId) {
        let sameGroup = available.filter(function (item) {
          return item.groupId === activeGroupId
        })
        if (!sameGroup.length) {
          sameGroup = remaining.filter(function (item) {
            return item.groupId === activeGroupId
          })
        }
        if (sameGroup.length) available = sameGroup
        else activeGroupId = null
      }
      if (!available.length) available = remaining

      let best = null
      for (let a = 0; a < available.length; a++) {
        const item = available[a]
        for (let c = 0; c < item.candidates.length; c++) {
          const cand = item.candidates[c]
          const cost = entryCandidateCost(cand, cursor, cursorTangent, objective)
          if (!best ||
              cost < best.cost - 1e-9 ||
              (Math.abs(cost - best.cost) <= 1e-9 &&
                (item.baseRank < best.item.baseRank ||
                  (item.baseRank === best.item.baseRank &&
                    item.naturalIndex < best.item.naturalIndex)))) {
            best = { item: item, cand: cand, cost: cost }
          }
        }
      }
      if (!best) {
        best = { item: available[0], cand: available[0].candidates[0], cost: 0 }
      }

      const chosen = best.item
      ids.push(chosen.entry.id)
      const nextCursor = candidateCursorExit(best.cand)
      if (nextCursor) {
        cursor.x = nextCursor.x
        cursor.y = nextCursor.y
      }
      cursorTangent = candidateCursorTangent(best.cand) || cursorTangent
      remainingSet[chosen.entry.id] = false
      const idx = remaining.indexOf(chosen)
      if (idx >= 0) remaining.splice(idx, 1)

      if (options.groups) {
        const groupId = chosen.groupId
        if (groupId) {
          let stillRemaining = false
          for (let k = 0; k < remaining.length; k++) {
            if (remaining[k].groupId === groupId) {
              stillRemaining = true
              break
            }
          }
          activeGroupId = stillRemaining ? groupId : null
        } else {
          activeGroupId = null
        }
      }
    }

    if (ids.length > 1 && ids.length <= 80) {
      ids = improveOrderByRelocation(ids, itemById, options, objective)
    }

    // Guarantee that inner-first ordering is never worse than the plain
    // containment-sorted baseline when group constraints are not active.
    if (options.innerFirst && !options.groups) {
      const baseline = entries.slice().sort(innerFirstCompare).map(function (e) { return e.id })
      const initialPos = { x: initialKnifePosition.x, y: initialKnifePosition.y }
      if (isValidRelocationOrder(baseline, itemById, options) &&
          orderCost(baseline, itemById, initialPos, objective) <
            orderCost(ids, itemById, initialPos, objective) - 1e-9) {
        ids = baseline
      }
    }
    return ids
  }

  function computeStrategyOrder (strategy, entries) {
    if (!entries.length) return []
    if (strategy === 'inner-first') {
      return entries.slice().sort(innerFirstCompare).map(function (e) { return e.id })
    }
    if (strategy === 'optimize' || strategy === 'inner-optimize') {
      return computeOptimizedOrder(entries, {
        travel: true,
        swivel: !!settings.reduce_swivel,
        innerFirst: strategy === 'inner-optimize',
        groups: false,
        borderLast: true
      })
    }
    return entries.slice().sort(defaultCompare).map(function (e) { return e.id })
  }

  function resolveOrderedEntries (entries) {
    if (!entries.length) {
      pathOrder = []
      return []
    }
    const byId = {}
    entries.forEach(function (e) { byId[e.id] = e })
    const defaultSorted = entries.slice().sort(defaultCompare)
    if (!pathOrder || !pathOrder.length) {
      pathOrder = defaultSorted.map(function (e) { return e.id })
    } else {
      const seen = {}
      const resolved = []
      pathOrder.forEach(function (id) {
        if (byId[id] && !seen[id]) {
          seen[id] = true
          resolved.push(id)
        }
      })
      defaultSorted.forEach(function (e) {
        if (!seen[e.id]) {
          seen[e.id] = true
          resolved.push(e.id)
        }
      })
      pathOrder = resolved
    }
    return pathOrder.map(function (id) { return byId[id] }).filter(Boolean)
  }

  function assignEntryPoints (orderedEntries, objective) {
    const selections = []
    let cursor = { x: initialKnifePosition.x, y: initialKnifePosition.y }
    let cursorTangent = getInitialEntryTangent()
    let travel = 0
    for (let i = 0; i < orderedEntries.length; i++) {
      const entry = orderedEntries[i]
      const pick = bestCandidate(entry.candidates, cursor, cursorTangent, objective)
      const chosen = pick.cand
      travel += pick.dist
      applyEntryChoice(entry, chosen)
      const exitPivot = candidateCursorExit(chosen) || chosen.exitPivot
      selections.push({
        point: chosen.point,
        tangent: chosen.tangent,
        reverse: !!chosen.reverse,
        arcOffset: chosen.arcOffset !== undefined ? chosen.arcOffset : null,
        exitTangent: candidateCursorTangent(chosen) || chosen.exitTangent,
        startPivot: { x: chosen.leadStartPivot ? chosen.leadStartPivot.x : chosen.startPivot.x,
          y: chosen.leadStartPivot ? chosen.leadStartPivot.y : chosen.startPivot.y },
        exitPivot: { x: exitPivot.x, y: exitPivot.y }
      })
      cursor = { x: exitPivot.x, y: exitPivot.y }
      cursorTangent = candidateCursorTangent(chosen) || cursorTangent
    }
    return { selections: selections, travel: travel }
  }

  function createDragknifePathFromList (pathList) {
    const grp = []
    for (let idx = 0; idx < pathList.length; idx++) {
      const p = createDragknifePath(pathList[idx])
      grp.push.apply(grp, p)
    }
    return grp
  }

  function createDragknifePath (path) {
    const p = new paper.Path({ insert: false })
    p.original_path = path
    p.pathId = path.pathId
    p.strokeColor = '#000000'
    p.strokeWidth = 0.4

    let cnt = 0
    let lastLoc = null

    function addSample (loc) {
      const tan = loc.tangent
      const pt = loc.point
      const tanSc = tan.multiply(settings.knife_size)
      const ptNew = pt.add(tanSc)

      if (lastLoc !== null && Math.abs(lastLoc.tangent.angle - loc.tangent.angle) < settings.curve_quality) {
        if (cnt === 1) {
          p.lineTo(ptNew)
          p.curves[p.curves.length - 1].tan_sc = tanSc
        } else {
          p.segments[p.segments.length - 1].point = ptNew
        }
      } else {
        if (p.segments.length === 0) {
          p.moveTo(ptNew)
        } else {
          p.lineTo(ptNew)
          p.curves[p.curves.length - 1].tan_sc = tanSc
        }
        lastLoc = loc
      }
      cnt++
    }

    for (let i = 0; i < path.curves.length; i++) {
      const curve = path.curves[i]
      const len = curve.length
      if (!(len > 1e-9)) {
        // Degenerate curve: still contribute its start point.
        addSample(curve.getLocationAtTime(0))
      } else {
        const delta = settings.precision / len
        if (delta >= 1) {
          // Curve shorter than the sampling precision: keep at least one
          // sample so small features are not silently dropped.
          addSample(curve.getLocationAtTime(0))
        } else {
          for (let ofs = 0; ofs < 1 - delta; ofs += delta) {
            addSample(curve.getLocationAtTime(ofs))
          }
        }
        // Ensure the end of the last curve is cut exactly on open paths
        // (important for configured lead-ins/lead-outs). Closed paths must
        // not sample their closure endpoint: Paper's closed-contour endpoint
        // tangent wraps to the first edge and would append a chord back to
        // the pivot start.
        if (i === path.curves.length - 1 && !path.closed) {
          addSample(curve.getLocationAtTime(1))
        }
      }

      // Add a rotation circle between consecutive curves of a path.
      if (i < path.curves.length - 1) {
        const edge = getEdgeInfo(curve.segment2)
        const angle = edge.angle
        if (angle >= settings.angle_threshold) {
          const cPt = edge.point
          const cTanSc = edge.a.tangent.multiply(settings.knife_size)
          const cPtNew = cPt.add(cTanSc)

          const nPt = edge.point
          const nTanSc = edge.b.tangent.multiply(settings.knife_size)
          const nPtNew = nPt.add(nTanSc)

          const center = nPt
          const from = cPtNew
          const to = nPtNew
          const isClockwise = edge.angle_directed < 0.0
          const middle = cTanSc.rotate(edge.angle_directed / 2)
          const through = center.add(middle)

          const lenC = p.curves.length
          p.arcTo(through, to)
          const arcEnd = p.curves.length - 1
          for (let c = lenC; c <= arcEnd; c++) {
            p.curves[c].isArcPart = true
          }
          p.curves[lenC].isBeforeArc = true
          p.curves[arcEnd].isArc = true
          p.curves[arcEnd].arc_center = center
          p.curves[arcEnd].arc_start = from
          p.curves[arcEnd].arc_end = to
          p.curves[arcEnd].arc_clockwise = isClockwise
        }
      }
    }
    return [p]
  }

  function adjustDragKnifeAngle (dragknifePath) {
    for (let idx = 0; idx < dragknifePath.length; idx++) {
      let curPath = null
      let curLastCurve = null
      let curTanSc = null
      if (idx === 0) {
        curTanSc = initialKnifeTangent
      } else {
        curPath = dragknifePath[idx - 1]
        curLastCurve = curPath.curves[curPath.curves.length - 1]
        curTanSc = curLastCurve.tan_sc
      }

      const nxtPath = dragknifePath[idx]
      const nxtFirstCurve = nxtPath.curves[0]
      let nxtTanSc = nxtFirstCurve.tan_sc
      if (!curTanSc || !nxtTanSc) continue

      // Add rotation circle at the beginning of the next path.
      const nLoc = nxtFirstCurve.getLocationAtTime(0.0)
      const nPt = nLoc.point

      const a1 = curTanSc.getDirectedAngle(nxtTanSc)
      const angle = Math.abs(a1)

      if (angle >= settings.angle_threshold) {
        const to = nPt
        const center = nPt.subtract(nxtTanSc)
        const from = center.add(curTanSc)
        const isClockwise = a1 < 0.0
        const middle = curTanSc.rotate(a1 / 2)
        const through = center.add(middle)
        const p = new paper.Path({ insert: false })
        p.moveTo(from)
        p.arcTo(through, to)
        const arcCount = p.curves.length
        nxtPath.insertSegments(0, p.segments)
        for (let c = 0; c < arcCount; c++) {
          nxtPath.curves[c].isArcPart = true
        }
        nxtPath.curves[0].isBeforeArc = true
        nxtPath.curves[arcCount - 1].isArc = true
        nxtPath.curves[arcCount - 1].arc_center = center
        nxtPath.curves[arcCount - 1].arc_start = from
        nxtPath.curves[arcCount - 1].arc_end = to
        nxtPath.curves[arcCount - 1].arc_clockwise = isClockwise
      }
    }
    return dragknifePath
  }

  function getEdgeInfo (segment) {
    const outInfo = getSegmentOutInfo(segment)
    const inInfo = getSegmentInInfo(segment)
    const pt = segment.point
    const tangentA = inInfo.tangent
    const tangentB = outInfo.tangent
    const angleDirected = tangentA.getDirectedAngle(tangentB)
    const angle = Math.abs(angleDirected)
    return {
      point: pt,
      a: { tangent: tangentA },
      b: { tangent: tangentB },
      angle: angle,
      angle_directed: angleDirected
    }
  }

  function getSegmentOutInfo (segment) {
    const pt = segment.point
    let tangent = null
    const hasOut = !segment.handleOut.isZero()
    if (hasOut) {
      tangent = segment.handleOut.normalize()
    } else {
      const hasNext = segment.path.closed || !segment.isLast()
      if (hasNext) {
        const next = segment.next
        const hasIn = !next.handleIn.isZero()
        if (hasIn) {
          tangent = next.point.add(next.handleIn).subtract(pt).normalize()
        } else {
          tangent = next.point.subtract(pt).normalize()
        }
      } else {
        const hasPrev = segment.path.closed || !segment.isFirst()
        if (hasPrev) {
          const prev = segment.previous
          const hasPrevOut = !prev.handleOut.isZero()
          if (hasPrevOut) {
            tangent = pt.subtract(prev.point.add(prev.handleOut)).normalize()
          } else {
            tangent = pt.subtract(prev.point).normalize()
          }
        } else {
          tangent = new paper.Point(0, 0)
        }
      }
    }
    return { point: pt, tangent: tangent }
  }

  function getSegmentInInfo (segment) {
    const pt = segment.point
    let tangent = null
    const hasIn = !segment.handleIn.isZero()
    if (hasIn) {
      tangent = segment.handleIn.multiply(-1).normalize()
    } else {
      const hasPrev = segment.path.closed || !segment.isFirst()
      if (hasPrev) {
        const prev = segment.previous
        const hasPrevOut = !prev.handleOut.isZero()
        if (hasPrevOut) {
          tangent = pt.subtract(prev.point.add(prev.handleOut)).normalize()
        } else {
          tangent = pt.subtract(prev.point).normalize()
        }
      } else {
        const hasNext = segment.path.closed || !segment.isLast()
        if (hasNext) {
          const next = segment.next
          const hasNextIn = !next.handleIn.isZero()
          if (hasNextIn) {
            tangent = next.point.add(next.handleIn).subtract(pt).normalize()
          } else {
            tangent = next.point.subtract(pt).normalize()
          }
        } else {
          tangent = new paper.Point(0, 0)
        }
      }
    }
    return { point: pt, tangent: tangent }
  }

  // ---------------------------------------------------------------------
  // G-code generation
  // ---------------------------------------------------------------------

  function fmtNumber (value) {
    let n = Number(value)
    if (!Number.isFinite(n)) n = 0
    let s = n.toFixed(3)
    if (s === '-0.000') s = '0.000'
    return s
  }

  function createGcodeNumber (token, value) {
    return token + fmtNumber(value)
  }

  function createGcodeLinenumber (value) {
    return 'N' + value.toFixed(0)
  }

  function createGcodeGoto (pt) {
    return 'G0' + createGcodeNumber('X', pt.x) + createGcodeNumber('Y', pt.y)
  }

  function createGcodeArc (ptCenter, ptStart, ptEnd, clockwise, withFeed) {
    const x = createGcodeNumber('X', ptEnd.x)
    const y = createGcodeNumber('Y', ptEnd.y)
    const i = createGcodeNumber('I', ptCenter.x - ptStart.x)
    const j = createGcodeNumber('J', ptCenter.y - ptStart.y)
    const feed = withFeed ? 'F' + settings.feed_rate.toFixed(1) : ''
    return (clockwise ? 'G2' : 'G3') + x + y + i + j + feed
  }

  function createGcodeLine (curve, withFeed) {
    return createGcodeLinePt(curve.point2, withFeed)
  }

  function createGcodeLinePt (pt, withFeed) {
    const feed = withFeed ? 'F' + settings.feed_rate.toFixed(1) : ''
    return 'G1' + createGcodeNumber('X', pt.x) + createGcodeNumber('Y', pt.y) + feed
  }

  function createGcodeZDown (depth) {
    return 'G1' + createGcodeNumber('Z', depth) + 'F' + settings.feed_rate_z.toFixed(1)
  }

  function createGcodeForInitialAlignment () {
    const align = getInitialAlignment()
    if (!align.active) return []
    const out = []
    out.push(createGcodeZDown(settings.mov_depth))
    out.push(createGcodeGoto(align.start))
    out.push(createGcodeZDown(settings.cut_depth))
    out.push(createGcodeLinePt(align.end, true))
    return out
  }

  function createGcodeForPath (convertedPath) {
    if (!convertedPath || !convertedPath.curves || convertedPath.curves.length === 0) return []

    const out = []
    out.push(createGcodeZDown(settings.mov_depth))

    let isFirst = true
    let needFeed = true

    for (let idx = 0; idx < convertedPath.curves.length; idx++) {
      const curve = convertedPath.curves[idx]
      if (curve.isArcPart === true) {
        // The whole swivel arc emits one G2/G3 move from the last piece's
        // stored arc metadata; skip the other Paper.js arc pieces.
        if (curve.isArc !== true) continue

        const center = curve.arc_center
        const start = curve.arc_start
        const end = curve.arc_end
        const clockwise = curve.arc_clockwise

        const angle = start.subtract(center).getAngle(end.subtract(center))
        if (angle >= settings.angle_threshold) {
          if (isFirst) {
            out.push(createGcodeGoto(start))
            isFirst = false
          } else {
            out.push(createGcodeLinePt(start, needFeed))
            needFeed = false
          }

          out.push(createGcodeZDown(settings.rot_depth))
          out.push(createGcodeArc(center, start, end, clockwise, true))
          needFeed = false
          out.push(createGcodeZDown(settings.cut_depth))
          needFeed = true
        } else {
          if (isFirst) {
            out.push(createGcodeGoto(curve.point1))
            out.push(createGcodeZDown(settings.cut_depth))
            needFeed = true
            isFirst = false
          }
          out.push(createGcodeLine(curve, needFeed))
          needFeed = false
        }
        continue
      }

      if (isFirst) {
        out.push(createGcodeGoto(curve.point1))
        out.push(createGcodeZDown(settings.cut_depth))
        needFeed = true
        isFirst = false
      }
      out.push(createGcodeLine(curve, needFeed))
      needFeed = false
    }
    return out
  }

  function generateGcode (projectRef, width, height) {
    if (!convertedPaths || convertedPaths.length === 0) return ''

    const data = []
    data.push('G00G21G17G90G40G49G80') // rapid, mm, XY plane, absolute, cancel comp/offsets/motion
    data.push('G71G91.1') // mm, incremental IJ
    data.push('S0M3') // spindle off
    data.push('G94') // feed per minute
    data.push('X0.000Y0.000F' + settings.feed_rate.toFixed(1))
    data.push(createGcodeZDown(settings.mov_depth))

    data.push.apply(data, createGcodeForInitialAlignment())

    for (let idp = 0; idp < convertedPaths.length; idp++) {
      const convertedPath = convertedPaths[idp]
      const pathData = createGcodeForPath(convertedPath)
      data.push.apply(data, pathData)
    }

    data.push(createGcodeZDown(settings.mov_depth))
    data.push(createGcodeGoto(new paper.Point(0, 0)))
    data.push('M9') // coolant off
    data.push('M30') // program end and rewind

    const currentDate = new Date()
    let val = ''
    val += '( Dragknife Toolpath)\r\n'
    val += '( File created: ' + currentDate.toGMTString() + ')\r\n'
    val += '( for Mach3 )\r\n'
    val += '( Material Size)\r\n'
    val += '( ' + createGcodeNumber('X=', width) + ', ' + createGcodeNumber('Y=', height) + ', ' + createGcodeNumber('Z=', settings.material_thickness) + ')\r\n'
    val += '( Knife Offset: ' + fmtNumber(settings.knife_size) + ' mm, Blade: ' + fmtNumber(settings.blade_width) + ' x ' + fmtNumber(settings.blade_length) + ' mm)\r\n'
    val += '( Feed XY: ' + settings.feed_rate.toFixed(1) + ', Feed Z: ' + settings.feed_rate_z.toFixed(1) + ')\r\n'
    val += '( Depths - Move: ' + fmtNumber(settings.mov_depth) + ', Rotation: ' + fmtNumber(settings.rot_depth) + ', Cut: ' + fmtNumber(settings.cut_depth) + ')\r\n'
    val += '( Path - Precision: ' + fmtNumber(settings.precision) + ' mm, Curve Quality: ' + fmtNumber(settings.curve_quality) + ' deg, Angle Threshold: ' + fmtNumber(settings.angle_threshold) + ' deg)\r\n'
    const alignInfo = getInitialAlignment()
    if (alignInfo.active) {
      val += '( Initial Alignment: X=' + fmtNumber(alignInfo.start.x) + ', Below=' + fmtNumber(alignInfo.below) + ', Length=' + fmtNumber(alignInfo.length) + ')\r\n'
    } else {
      val += '( Initial Alignment: Off)\r\n'
    }

    let number = 100
    let lastGcode = null
    for (let idy = 0; idy < data.length; idy++) {
      const line = data[idy]
      if (line !== lastGcode) {
        val += createGcodeLinenumber(number) + line + '\r\n'
        lastGcode = line
        number += 10
      }
    }
    val += '%\r\n'
    return val
  }

  // ---------------------------------------------------------------------
  // Rendering / view
  // ---------------------------------------------------------------------

  function attachPointerHandlers () {
    if (!canvasEl) return
    let dragging = false
    let lastX = 0
    let lastY = 0
    let moved = false

    canvasEl.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return
      dragging = true
      moved = false
      lastX = e.clientX
      lastY = e.clientY
      canvasEl.classList.add('grabbing')
    })
    window.addEventListener('mousemove', function (e) {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      if (Math.abs(dx) + Math.abs(dy) > 0) moved = true
      lastX = e.clientX
      lastY = e.clientY
      viewState.tx += dx
      viewState.ty += dy
      viewState.userAdjusted = true
      updateView()
    })
    window.addEventListener('mouseup', function () {
      if (!dragging) return
      dragging = false
      canvasEl.classList.remove('grabbing')
      if (moved) viewState.fitted = true
    })
    canvasEl.addEventListener('wheel', function (e) {
      if (!source) return
      e.preventDefault()
      const rect = canvasEl.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const factor = Math.exp(-e.deltaY * 0.0015)
      zoomAt(sx, sy, factor)
    }, { passive: false })
    canvasEl.addEventListener('dblclick', function () {
      fitToView()
    })
  }

  function resize () {
    if (!paperReady || !canvasEl) return
    const parent = canvasEl.parentElement
    const w = Math.max(parent ? parent.clientWidth : 600, 100)
    const h = Math.max(parent ? parent.clientHeight : 400, 100)
    paper.view.viewSize = new paper.Size(w, h)
    if (!viewState.userAdjusted || !viewState.fitted) {
      if (source) fitToView()
      else updateView()
    } else {
      updateView()
    }
  }

  function updateView () {
    if (!paperReady) return
    const zoom = viewState.zoom
    const tx = viewState.tx
    const ty = viewState.ty
    paper.view.matrix = new paper.Matrix(zoom, 0, 0, -zoom, tx, ty)
    paper.view.update()
    updateOrderLabels()
  }

  function getOrderLabelStyleSheet () {
    if (orderLabelStyleSheet || orderLabelStyleSheetChecked) return orderLabelStyleSheet
    orderLabelStyleSheetChecked = true
    try {
      if (typeof CSSStyleSheet !== 'function' || !document.adoptedStyleSheets) return null
      orderLabelStyleSheet = new CSSStyleSheet()
      document.adoptedStyleSheets = document.adoptedStyleSheets.concat(orderLabelStyleSheet)
    } catch (err) {
      orderLabelStyleSheet = null
    }
    return orderLabelStyleSheet
  }

  function renderOrderLabels () {
    if (!orderLabelsEl) return
    while (orderLabelsEl.firstChild) orderLabelsEl.removeChild(orderLabelsEl.firstChild)
    orderLabelEls = []
    const sheet = getOrderLabelStyleSheet()
    if (sheet) sheet.replaceSync('')
    if (!source || !settings.show_order) return

    orderInfo.forEach(function (info) {
      const key = 'ol' + info.index
      const el = document.createElement('div')
      el.className = 'order-label' + (info.isBorder ? ' border' : '')
      el.dataset.pathId = info.id
      el.dataset.styleKey = key
      el.title = info.label + ' · cut #' + info.index + ' · click to edit lead-out'
      el.addEventListener('click', function (e) {
        e.stopPropagation()
        if (typeof onOrderLabelClick === 'function') onOrderLabelClick(info.id)
      })

      const num = document.createElement('span')
      num.className = 'order-label-num'
      num.textContent = String(info.index)
      el.appendChild(num)

      let posRule = null
      if (sheet) {
        posRule = sheet.cssRules[sheet.insertRule(
          '.order-label[data-style-key="' + key + '"]{left:0px;top:0px}',
          sheet.cssRules.length
        )]
      }

      function setArrow (arrowEl, tan, offsetPx, suffix) {
        const t = tan || { x: 1, y: 0 }
        const angle = Math.atan2(-t.y, t.x)
        const perpX = -Math.sin(angle) * offsetPx
        const perpY = Math.cos(angle) * offsetPx
        const angleDeg = angle * 180 / Math.PI
        const transform = 'translate(' + perpX.toFixed(1) + 'px,' +
          perpY.toFixed(1) + 'px) rotate(' + angleDeg.toFixed(1) + 'deg)'
        if (sheet) {
          const arrowKey = key + '-' + suffix
          arrowEl.dataset.styleKey = arrowKey
          sheet.insertRule(
            '.order-label-arrow[data-style-key="' + arrowKey + '"]{transform:' + transform + '}',
            sheet.cssRules.length
          )
        } else {
          arrowEl.style.transform = transform
        }
      }

      const inArrow = document.createElement('span')
      inArrow.className = 'order-label-arrow in'
      inArrow.title = 'In / start direction'
      setArrow(inArrow, info.inTangent || info.entryTangent, -3.5, 'in')
      el.appendChild(inArrow)

      const outArrow = document.createElement('span')
      outArrow.className = 'order-label-arrow out'
      outArrow.title = 'Out / exit direction'
      setArrow(outArrow, info.outTangent || info.entryTangent, 3.5, 'out')
      el.appendChild(outArrow)

      orderLabelsEl.appendChild(el)
      orderLabelEls.push({ el: el, info: info, posRule: posRule })
    })
    updateOrderLabels()
  }

  function updateOrderLabels () {
    if (!orderLabelsEl || !orderLabelEls.length) return
    const zoom = viewState.zoom
    const tx = viewState.tx
    const ty = viewState.ty
    for (let i = 0; i < orderLabelEls.length; i++) {
      const item = orderLabelEls[i]
      const sx = zoom * item.info.entry.x + tx
      const sy = -zoom * item.info.entry.y + ty
      if (item.posRule) {
        item.posRule.style.left = sx.toFixed(1) + 'px'
        item.posRule.style.top = sy.toFixed(1) + 'px'
      } else {
        item.el.style.left = sx.toFixed(1) + 'px'
        item.el.style.top = sy.toFixed(1) + 'px'
      }
    }
  }

  function fitToView () {
    if (!paperReady || !canvasEl) return
    const parent = canvasEl.parentElement
    const w = Math.max(parent ? parent.clientWidth : 600, 100)
    const h = Math.max(parent ? parent.clientHeight : 400, 100)
    let minX = 0
    let minY = 0
    let maxX = 100
    let maxY = 100
    if (source) {
      minX = 0
      minY = 0
      maxX = source.materialWidth
      maxY = source.materialHeight
      const align = getInitialAlignment()
      if (align.active) {
        minX = Math.min(minX, align.start.x, align.end.x)
        maxX = Math.max(maxX, align.start.x, align.end.x)
        minY = Math.min(minY, align.start.y, align.end.y)
        maxY = Math.max(maxY, align.start.y, align.end.y)
      }
    }
    const boundsW = Math.max(maxX - minX, 1e-3)
    const boundsH = Math.max(maxY - minY, 1e-3)
    const pad = FIT_PADDING * 2
    const zoom = Math.min((w - pad) / boundsW, (h - pad) / boundsH)
    const safeZoom = Math.max(zoom, 0.001)
    viewState.zoom = safeZoom
    viewState.tx = w / 2 - ((minX + maxX) / 2) * safeZoom
    viewState.ty = h / 2 + ((minY + maxY) / 2) * safeZoom
    viewState.fitted = true
    viewState.userAdjusted = false
    updateView()
  }

  function zoomAt (sx, sy, factor) {
    const oldZoom = viewState.zoom
    const newZoom = Math.max(0.001, Math.min(oldZoom * factor, 100000))
    // Project coordinate under pointer before zoom:
    const px = (sx - viewState.tx) / oldZoom
    const py = (viewState.ty - sy) / oldZoom
    viewState.zoom = newZoom
    viewState.tx = sx - px * newZoom
    viewState.ty = sy + py * newZoom
    viewState.userAdjusted = true
    viewState.fitted = true
    updateView()
  }

  function zoomBy (factor) {
    if (!canvasEl) return
    const parent = canvasEl.parentElement
    const w = parent ? parent.clientWidth : 600
    const h = parent ? parent.clientHeight : 400
    zoomAt(w / 2, h / 2, factor)
  }

  function getOrderInfo () {
    return orderInfo.map(function (item) {
      return {
        id: item.id,
        index: item.index,
        label: item.label,
        closed: item.closed,
        isBorder: item.isBorder,
        length: item.length,
        hasArea: !!item.hasArea,
        entryArc: item.entryArc === null || item.entryArc === undefined ? null : Number(item.entryArc),
        reversed: !!item.reversed,
        directionOverride: item.directionOverride === undefined
          ? null
          : (item.directionOverride === null ? null : !!item.directionOverride),
        entryOffsetOverride: item.entryOffsetOverride === null || item.entryOffsetOverride === undefined
          ? null
          : Number(item.entryOffsetOverride),
        inTangent: item.inTangent ? { x: item.inTangent.x, y: item.inTangent.y } : null,
        outTangent: item.outTangent ? { x: item.outTangent.x, y: item.outTangent.y } : null,
        leadInType: item.leadInType || 'none',
        leadInLength: Number(item.leadInLength) || 0,
        leadInOverrideType: item.leadInOverrideType || '',
        leadInOverrideLength: item.leadInOverrideLength === null || item.leadInOverrideLength === undefined
          ? null
          : Number(item.leadInOverrideLength),
        leadOutType: item.leadOutType || 'none',
        leadOutLength: Number(item.leadOutLength) || 0,
        leadOutOverrideType: item.leadOutOverrideType || '',
        leadOutOverrideLength: item.leadOutOverrideLength === null || item.leadOutOverrideLength === undefined
          ? null
          : Number(item.leadOutOverrideLength),
        entry: { x: item.entry.x, y: item.entry.y }
      }
    })
  }

  function makeState () {
    return {
      gcode: gcode,
      stats: stats,
      settings: getSettings(),
      fileName: fileName,
      hasSource: !!source,
      warnings: warnings.slice(),
      order: getOrderInfo(),
      orderLabel: orderLabel,
      projectRestored: projectRestored
    }
  }

  function emitChange () {
    if (typeof onChange === 'function') {
      onChange(makeState())
    }
  }

  function svgPathData (path, height) {
    const curves = path.curves
    if (!curves || !curves.length) return ''
    function sx (x) { return fmtNumber(x) }
    function sy (y) { return fmtNumber(height - y) }
    let d = ''
    const first = curves[0].segment1.point
    d += 'M' + sx(first.x) + ',' + sy(first.y)
    for (let i = 0; i < curves.length; i++) {
      const curve = curves[i]
      const p1 = curve.segment1
      const p2 = curve.segment2
      const c1 = p1.point.add(p1.handleOut)
      const c2 = p2.point.add(p2.handleIn)
      if (p1.handleOut.isZero() && p2.handleIn.isZero()) {
        d += 'L' + sx(p2.point.x) + ',' + sy(p2.point.y)
      } else {
        d += 'C' + sx(c1.x) + ',' + sy(c1.y) + ' ' +
          sx(c2.x) + ',' + sy(c2.y) + ' ' +
          sx(p2.point.x) + ',' + sy(p2.point.y)
      }
    }
    if (path.closed) d += 'Z'
    return d
  }

  function exportSvgText () {
    if (!paperReady || !source) return ''
    const W = source.materialWidth
    const H = source.materialHeight
    let svg = '<?xml version="1.0" encoding="UTF-8"?>\n'
    svg += '<svg xmlns="http://www.w3.org/2000/svg" width="' + fmtNumber(W) + 'mm" height="' + fmtNumber(H) + 'mm" viewBox="0 0 ' + fmtNumber(W) + ' ' + fmtNumber(H) + '">\n'
    svg += '  <rect x="0" y="0" width="' + fmtNumber(W) + '" height="' + fmtNumber(H) + '" fill="#ffffff" stroke="#94a3b8" stroke-width="0.2"/>\n'
    svg += '  <g fill="none" stroke="#000000" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round">\n'
    for (let i = 0; i < convertedPaths.length; i++) {
      const d = svgPathData(convertedPaths[i], H)
      if (d) svg += '    <path d="' + d + '"/>\n'
    }
    svg += '  </g>\n</svg>\n'

    const projectPayload = {
      format: PROJECT_FORMAT,
      version: PROJECT_VERSION,
      createdAt: new Date().toISOString(),
      contentHash: svgContentHash(svg),
      settings: getSettings(),
      order: Array.isArray(pathOrder) ? pathOrder.slice() : null,
      orderLabel: orderLabel,
      pathLeadOutOverrides: cloneLeadOverrideMap(pathLeadOutOverrides),
      pathLeadInOverrides: cloneLeadOverrideMap(pathLeadInOverrides),
      pathDirectionOverrides: cloneDirectionOverrides(pathDirectionOverrides),
      pathEntryOffsets: cloneEntryOffsets(pathEntryOffsets),
      sourceSvg: typeof source.rawSvgText === 'string' ? source.rawSvgText : '',
      sourceSvgHash: hashString(typeof source.rawSvgText === 'string' ? source.rawSvgText : '')
    }
    const metadataLine = '  <metadata id="' + PROJECT_METADATA_ID + '">' +
      xmlEscape(JSON.stringify(projectPayload)) + '</metadata>\n'
    const firstLineEnd = svg.indexOf('\n')
    const secondLineEnd = firstLineEnd >= 0 ? svg.indexOf('\n', firstLineEnd + 1) : -1
    if (secondLineEnd >= 0) {
      return svg.slice(0, secondLineEnd + 1) + metadataLine + svg.slice(secondLineEnd + 1)
    }
    return svg
  }

  function getReferencePolylines () {
    return referencePolylines.map(function (line) {
      return line.map(function (p) { return [p[0], p[1]] })
    })
  }

  function getSolverPolylines () {
    return solverPolylines.map(function (line) {
      return line.map(function (p) { return [p[0], p[1]] })
    })
  }

  function getLeadOverlays () {
    return {
      leadIns: leadOverlayPolylines.leadIns.map(function (line) {
        return line.map(function (p) { return [p[0], p[1]] })
      }),
      leadOuts: leadOverlayPolylines.leadOuts.map(function (line) {
        return line.map(function (p) { return [p[0], p[1]] })
      })
    }
  }

  function updateLeadOverrideMap (map, id, updates) {
    const current = Object.assign({}, map[id] || {})
    if (updates && typeof updates === 'object') {
      if ('type' in updates) {
        const type = String(updates.type || '')
        if (!type || type === 'global' || type === 'default') delete current.type
        else if (OVERCUT_MODES.indexOf(type) >= 0) current.type = type
      }
      if ('length' in updates) {
        if (updates.length === '' || updates.length === null || updates.length === undefined) {
          delete current.length
        } else {
          const n = Number(updates.length)
          if (Number.isFinite(n) && n >= 0) current.length = n
        }
      }
    }
    if (Object.keys(current).length) map[id] = current
    else delete map[id]
  }

  function setPathLeadOut (id, updates) {
    if (!source || !paperReady) return makeState()
    updateLeadOverrideMap(pathLeadOutOverrides, id, updates)
    rebuild()
    return makeState()
  }

  function setPathLeadIn (id, updates) {
    if (!source || !paperReady) return makeState()
    updateLeadOverrideMap(pathLeadInOverrides, id, updates)
    rebuild()
    return makeState()
  }

  function setPathDirection (id, reversed) {
    if (!source || !paperReady) return makeState()
    const item = orderInfo.find(function (entry) { return entry.id === id })
    if (!item) return makeState()
    const previousReversed = item.reversed === true
    if (reversed === null || reversed === undefined || reversed === '') {
      delete pathDirectionOverrides[id]
    } else {
      pathDirectionOverrides[id] = !!reversed
    }
    // Keep a manual entry point at the same physical point when a closed
    // contour's winding is flipped.
    if (item.closed && previousReversed !== (pathDirectionOverrides[id] === true) &&
        Object.prototype.hasOwnProperty.call(pathEntryOffsets, id)) {
      const total = Number(item.length) || 0
      if (total > 1e-9) {
        const value = ((Number(pathEntryOffsets[id]) % total) + total) % total
        pathEntryOffsets[id] = ((total - value) % total + total) % total
      }
    }
    rebuild()
    return makeState()
  }

  function togglePathDirection (id) {
    if (!source || !paperReady) return makeState()
    const item = orderInfo.find(function (entry) { return entry.id === id })
    if (!item) return makeState()
    return setPathDirection(id, !item.reversed)
  }

  function setPathEntryOffset (id, offset) {
    if (!source || !paperReady) return makeState()
    const item = orderInfo.find(function (entry) { return entry.id === id })
    if (item && !item.closed) return makeState()
    if (offset === null || offset === undefined || offset === '') {
      delete pathEntryOffsets[id]
    } else {
      const n = Number(offset)
      if (!Number.isFinite(n)) return makeState()
      pathEntryOffsets[id] = n
    }
    rebuild()
    return makeState()
  }

  function slideEntryAtScreenPoint (id, clientX, clientY) {
    if (!source || !paperReady || !canvasEl) return makeState()
    const path = currentEntryPaths[id]
    if (!path || !path.closed) return makeState()
    const item = orderInfo.find(function (entry) { return entry.id === id })
    if (!item) return makeState()
    const rect = canvasEl.getBoundingClientRect()
    const sx = clientX - rect.left
    const sy = clientY - rect.top
    const wx = (sx - viewState.tx) / viewState.zoom
    const wy = (viewState.ty - sy) / viewState.zoom
    const loc = path.getNearestLocation(new paper.Point(wx, wy))
    if (!loc) return makeState()
    const total = Number(path.getLength()) || 0
    if (!(total > 1e-9)) return makeState()
    const localOffset = typeof loc.getOffset === 'function'
      ? Number(loc.getOffset()) || 0
      : Number(loc.offset) || 0
    const baseArc = Number(item.entryArc) || 0
    pathEntryOffsets[id] = ((baseArc + localOffset) % total + total) % total
    rebuild()
    return makeState()
  }

  function defaultBaseName (fallback) {
    const original = fileName || source && source.fileName || ''
    const base = original.replace(/\.svg$/i, '') || fallback || 'dragknife'
    return base
  }

  function defaultGcodeFileName () {
    return defaultBaseName('dragknife') + '.tap'
  }

  function defaultSvgFileName () {
    return defaultBaseName('dragknife') + '-toolpath.svg'
  }

  function currentOptimizerOptions () {
    return {
      travel: settings.optimize_travel !== false,
      swivel: !!settings.reduce_swivel,
      innerFirst: !!settings.optimize_inner_first,
      groups: !!settings.optimize_groups,
      borderLast: settings.optimize_border_last !== false
    }
  }

  function optimizeOrder (options) {
    if (!source || !paperReady) return makeState()
    if (options && typeof options === 'object') {
      const partial = {}
      OPTIMIZER_SETTING_KEYS.forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(options, key)) partial[key] = options[key]
      })
      if (Object.keys(partial).length) settings = normalizeSettings(partial)
    }
    rebuild(currentOptimizerOptions())
    return makeState()
  }

  function reorderPaths (strategy) {
    if (!source || !paperReady) return makeState()
    rebuild(strategy || 'default')
    return makeState()
  }

  function movePath (id, delta) {
    if (!source || !paperReady || !pathOrder) return makeState()
    const idx = pathOrder.indexOf(id)
    if (idx < 0) return makeState()
    const target = idx + Number(delta)
    if (!Number.isFinite(target) || target < 0 || target >= pathOrder.length) return makeState()
    const next = pathOrder.slice()
    next[idx] = next[target]
    next[target] = id
    pathOrder = next
    orderLabel = 'Custom'
    rebuild()
    return makeState()
  }

  global.DragKnifeConverter = {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    init: init,
    resize: resize,
    loadSvgText: loadSvgText,
    clearSource: clearSource,
    applySettings: applySettings,
    resetSettings: resetSettings,
    getSettings: getSettings,
    fitToView: fitToView,
    zoomIn: function () { zoomBy(1.2) },
    zoomOut: function () { zoomBy(1 / 1.2) },
    exportSvgText: exportSvgText,
    getReferencePolylines: getReferencePolylines,
    getSolverPolylines: getSolverPolylines,
    getLeadOverlays: getLeadOverlays,
    setPathLeadOut: setPathLeadOut,
    setPathLeadIn: setPathLeadIn,
    setPathDirection: setPathDirection,
    togglePathDirection: togglePathDirection,
    setPathEntryOffset: setPathEntryOffset,
    slideEntryAtScreenPoint: slideEntryAtScreenPoint,
    defaultGcodeFileName: defaultGcodeFileName,
    defaultSvgFileName: defaultSvgFileName,
    optimizeOrder: optimizeOrder,
    reorderPaths: reorderPaths,
    resetOrder: function () { return reorderPaths('default') },
    movePath: movePath,
    getState: makeState
  }
})(window)
