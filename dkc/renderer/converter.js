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
    material_thickness: 0.5,
    show_original: true
  }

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
    material_thickness: { min: 0, max: 1000 }
  }

  let paperReady = false
  let project = null
  let canvasEl = null
  let boardEl = null

  let settings = Object.assign({}, DEFAULT_SETTINGS)
  let source = null // { materialWidth, materialHeight, paths: normalized unmirrored geometries, fileName }
  let fileName = ''

  let backgroundLayer = null
  let ghostLayer = null
  let pathLayer = null
  let arcLayer = null

  let convertedPaths = []
  let materialShape = null
  let initialKnifePosition = null
  let initialKnifeTangent = null
  let gcode = ''
  let stats = emptyStats()
  let onChange = null

  // View transform: screen = (zoom * x + tx, -zoom * y + ty)
  const viewState = { zoom: 1, tx: 0, ty: 0, fitted: false }
  const FIT_PADDING = 48

  function emptyStats () {
    return {
      width: 0,
      height: 0,
      pathCount: 0,
      gcodeLines: 0,
      toolpathLength: 0,
      estimatedMinutes: 0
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

    paper.setup(canvasEl)
    paper.settings.insertItems = false
    project = paper.project
    paperReady = true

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

  function loadSvgText (svgText, name) {
    if (!paperReady) throw new Error('Converter is not initialized')
    if (typeof svgText !== 'string' || !svgText.trim()) {
      throw new Error('The SVG file is empty.')
    }

    let imported = null
    try {
      imported = project.importSVG(svgText, { expandShapes: true, insert: false })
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
      fileName: name || ''
    }
    fileName = name || ''
    viewState.fitted = false

    rebuild()
    fitToView()
    emitChange()
  }

  function clearSource () {
    source = null
    fileName = ''
    convertedPaths = []
    gcode = ''
    stats = emptyStats()
    if (paperReady) {
      project.clear()
      backgroundLayer = ghostLayer = pathLayer = arcLayer = null
      paper.view.update()
    }
    emitChange()
  }

  function collectRawPaths (item) {
    const result = []

    function visit (node) {
      if (!node) return
      const className = node.className
      if (className === 'Path') {
        const geometry = extractBakedGeometry(node)
        if (!geometry || !geometry.segments.length) return
        const bounds = geometryBounds(geometry)
        if (bounds.width <= 1e-7 && bounds.height <= 1e-7) return
        result.push({
          geometry: geometry,
          bounds: bounds,
          isRect: isAxisAlignedRect(geometry)
        })
        return
      }
      if (className === 'CompoundPath' || className === 'Group' || node.children) {
        const children = node.children || []
        for (let i = 0; i < children.length; i++) visit(children[i])
      }
    }

    visit(item)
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
    return { closed: !!geom.closed, segments: segments }
  }

  function mirrorGeometry (geom, width) {
    const segments = geom.segments.map(function (s) {
      return {
        point: [width - s.point[0], s.point[1]],
        handleIn: [-s.handleIn[0], s.handleIn[1]],
        handleOut: [-s.handleOut[0], s.handleOut[1]]
      }
    })
    return { closed: !!geom.closed, segments: segments }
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

  function rebuild () {
    if (!paperReady || !project) return
    convertedPaths = []
    materialShape = null

    project.clear()
    if (project.layers && project.layers.length) {
      // project.clear() leaves no layers; create fresh ones below.
    }

    const W = source.materialWidth
    const H = source.materialHeight

    backgroundLayer = new paper.Layer()
    backgroundLayer.name = 'background'
    project.addLayer(backgroundLayer)

    ghostLayer = new paper.Layer()
    ghostLayer.name = 'original'
    project.addLayer(ghostLayer)

    pathLayer = new paper.Layer()
    pathLayer.name = 'toolpath'
    project.addLayer(pathLayer)

    arcLayer = new paper.Layer()
    arcLayer.name = 'arcs'
    project.addLayer(arcLayer)

    // --- background: material sheet, grid and origin marker -------------
    const matRect = new paper.Path.Rectangle({
      rectangle: new paper.Rectangle(0, 0, W, H),
      fillColor: '#ffffff',
      strokeColor: '#94a3b8',
      strokeWidth: 0.6,
      insert: false
    })
    materialShape = matRect
    backgroundLayer.addChild(matRect)

    // Subtle 10 mm or adaptive grid clipped visually to the sheet by bounds.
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
      backgroundLayer.addChild(line)
    }
    for (let gy = gridStep; gy < H - 1e-6; gy += gridStep) {
      const line = new paper.Path.Line({
        from: [0, gy],
        to: [W, gy],
        strokeColor: gridColor,
        strokeWidth: 0.25,
        insert: false
      })
      backgroundLayer.addChild(line)
    }

    const originSize = Math.max(Math.min(W, H) * 0.025, 1.5)
    const origin = new paper.Path.Rectangle({
      rectangle: new paper.Rectangle(0, 0, originSize, originSize),
      fillColor: '#ef4444',
      strokeColor: '#b91c1c',
      strokeWidth: 0.35,
      insert: false
    })
    backgroundLayer.addChild(origin)

    // --- original artwork ghost -----------------------------------------
    let basePaths = source.paths
    if (settings.mirror) {
      basePaths = basePaths.map(function (g) { return mirrorGeometry(g, W) })
    }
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
    const rawPaths = basePaths.map(geometryToPaperPath)
    if (settings.cut_border) {
      rawPaths.push(geometryToPaperPath(borderGeometry(W, H)))
    }

    let pathList = rawPaths.filter(function (p) {
      return p.bounds.width > 1e-7 || p.bounds.height > 1e-7
    })

    initialKnifePosition = new paper.Point(0, -1 - settings.knife_size)
    initialKnifeTangent = new paper.Point(settings.knife_size, 0)

    pathList = sortPathObjects(pathList)
    pathList = recalculateStartForPathList(pathList)
    let dragknifePath = createDragknifePathFromList(pathList)
    dragknifePath = adjustDragKnifeAngle(dragknifePath)
    convertedPaths = dragknifePath

    // Draw toolpaths.
    dragknifePath.forEach(function (p) {
      const display = p.clone({ insert: false })
      display.strokeColor = '#1d4ed8'
      display.strokeWidth = 0.55
      display.strokeCap = 'round'
      display.strokeJoin = 'round'
      display.fillColor = null
      pathLayer.addChild(display)

      // Highlight rotation arcs.
      const curves = p.curves
      for (let i = 0; i < curves.length; i++) {
        const curve = curves[i]
        if (curve.isArc) {
          const arc = new paper.Path({
            insert: false,
            segments: [
              new paper.Segment(curve.segment1.point.clone(), curve.segment1.handleIn.clone(), curve.segment1.handleOut.clone()),
              new paper.Segment(curve.segment2.point.clone(), curve.segment2.handleIn.clone(), curve.segment2.handleOut.clone())
            ],
            strokeColor: '#ea580c',
            strokeWidth: 1.1,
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
    stats = {
      width: W,
      height: H,
      pathCount: convertedPaths.length,
      gcodeLines: lines,
      toolpathLength: toolpathLength,
      estimatedMinutes: toolpathLength / feed
    }

    paper.view.update()
    emitChange()
  }

  // ---------------------------------------------------------------------
  // Drag-knife path algorithm (ported from the original converter)
  // ---------------------------------------------------------------------

  function sortPathObjects (pathList) {
    pathList.sort(function (aPath, bPath) {
      const aClockwise = aPath.clockwise
      const bClockwise = bPath.clockwise
      const aArea = aPath.bounds.area
      const bArea = bPath.bounds.area
      if (aClockwise === true) {
        if (bClockwise === false) return 1
      } else if (bClockwise === true) {
        return -1
      }
      return aArea - bArea
    })
    return pathList
  }

  function recalculateStartForPathList (pathList) {
    return pathList.map(function (child) { return recalculateStartOfPath(child) })
  }

  function recalculateStartOfPath (path) {
    if (!path.curves || path.curves.length <= 1) return path
    if (!path.closed) return path

    // Prefer a corner near 90 degrees, otherwise use the sharpest corner.
    let breakBeforeCurveSegmentsIndex = 0
    let breakBeforeCurveSegmentsIndexNear90 = 0
    let edgeFound = false
    let minAngle = 180
    let minAngleNear90 = 90
    for (let idx = 0; idx < path.curves.length; idx++) {
      const cCurve = path.curves[idx]
      const edge = getEdgeInfo(cCurve.segment1)
      const angle = edge.angle

      if (angle < minAngle) {
        breakBeforeCurveSegmentsIndex = cCurve.segment1.index
        minAngle = angle
      }
      if (Math.abs(angle - 90) < minAngleNear90) {
        breakBeforeCurveSegmentsIndexNear90 = cCurve.segment1.index
        minAngleNear90 = Math.abs(angle - 90)
      }
      if (Math.abs(angle - 90) < 0.0001) {
        breakBeforeCurveSegmentsIndex = cCurve.segment1.index
        edgeFound = true
        break
      }
    }

    if (breakBeforeCurveSegmentsIndex + breakBeforeCurveSegmentsIndexNear90 === 0) {
      return path
    }
    if (!edgeFound && breakBeforeCurveSegmentsIndexNear90 > 0) {
      breakBeforeCurveSegmentsIndex = breakBeforeCurveSegmentsIndexNear90
    }

    const segmentsAll = path.segments
    const segmentsA = segmentsAll.slice(0, breakBeforeCurveSegmentsIndex)
    const segmentsB = segmentsAll.slice(breakBeforeCurveSegmentsIndex, segmentsAll.length)
    path.removeSegments()
    path.addSegments(segmentsB)
    path.addSegments(segmentsA)
    return path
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
    p.strokeColor = '#000000'
    p.strokeWidth = 0.4

    let cnt = 0
    let lastLoc = null
    for (let i = 0; i < path.curves.length; i++) {
      const curve = path.curves[i]
      const len = curve.length
      const delta = 1.0 / (len / settings.precision)

      for (let ofs = 0; ofs < 1 - delta; ofs += delta) {
        const loc = curve.getLocationAtTime(ofs)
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
          if (cnt === 0 && ofs === 0) {
            p.moveTo(ptNew)
          } else {
            p.lineTo(ptNew)
            p.curves[p.curves.length - 1].tan_sc = tanSc
          }
          lastLoc = loc
        }
        cnt++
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
          p.curves[lenC].isBeforeArc = true
          p.curves[p.curves.length - 1].isArc = true
          p.curves[p.curves.length - 1].arc_center = center
          p.curves[p.curves.length - 1].arc_start = from
          p.curves[p.curves.length - 1].arc_end = to
          p.curves[p.curves.length - 1].arc_clockwise = isClockwise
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
        const len = p.curves.length
        nxtPath.insertSegments(0, p.segments)
        nxtPath.curves[0].isBeforeArc = true
        nxtPath.curves[len - 1].isArc = true
        nxtPath.curves[len - 1].arc_center = center
        nxtPath.curves[len - 1].arc_start = from
        nxtPath.curves[len - 1].arc_end = to
        nxtPath.curves[len - 1].arc_clockwise = isClockwise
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

  function createGcodeNumber (token, value) {
    return token + Number(value).toFixed(3)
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

  function createGcodeForKnifeAngleAdjustment () {
    const out = []
    out.push(createGcodeZDown(settings.mov_depth))
    const startPt = initialKnifePosition
    const endPt = startPt.add(new paper.Point(settings.knife_size * 4, 0))
    out.push(createGcodeGoto(startPt))
    out.push(createGcodeZDown(settings.cut_depth))
    out.push(createGcodeLinePt(endPt, true))
    return out
  }

  function createGcodeForPath (convertedPath) {
    if (!convertedPath || !convertedPath.curves || convertedPath.curves.length === 0) return []

    const out = []
    out.push(createGcodeZDown(settings.mov_depth))

    let isFirst = true
    let isIgnore = false
    let needFeed = true

    for (let idx = 0; idx < convertedPath.curves.length; idx++) {
      const curve = convertedPath.curves[idx]
      if (curve.isArc === true || curve.isBeforeArc === true || isIgnore) {
        if (curve.isBeforeArc === true) isIgnore = true
        if (curve.isArc === true) isIgnore = false
        if (isIgnore === true) continue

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
          out.push(createGcodeLine(curve, needFeed))
          needFeed = false
        }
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

    for (let idp = 0; idp < convertedPaths.length; idp++) {
      const convertedPath = convertedPaths[idp]
      if (idp === 0) {
        data.push.apply(data, createGcodeForKnifeAngleAdjustment())
      }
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
  }

  function fitToView () {
    if (!paperReady || !canvasEl) return
    const parent = canvasEl.parentElement
    const w = Math.max(parent ? parent.clientWidth : 600, 100)
    const h = Math.max(parent ? parent.clientHeight : 400, 100)
    let boundsW = 100
    let boundsH = 100
    if (source) {
      boundsW = source.materialWidth
      boundsH = source.materialHeight
    }
    const pad = FIT_PADDING * 2
    const zoom = Math.min((w - pad) / Math.max(boundsW, 1e-3), (h - pad) / Math.max(boundsH, 1e-3))
    const safeZoom = Math.max(zoom, 0.001)
    viewState.zoom = safeZoom
    viewState.tx = w / 2 - (boundsW * safeZoom) / 2
    viewState.ty = h / 2 + (boundsH * safeZoom) / 2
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

  function emitChange () {
    if (typeof onChange === 'function') {
      onChange({
        gcode: gcode,
        stats: stats,
        settings: getSettings(),
        fileName: fileName,
        hasSource: !!source
      })
    }
  }

  function exportSvgText () {
    if (!paperReady || !source) return ''
    const scalePoint = new paper.Point(0, 0)
    const scaleFac = 96 / 25.4
    const scaleFacInv = 25.4 / 96

    const bgVis = backgroundLayer ? backgroundLayer.visible : false
    const ghostVis = ghostLayer ? ghostLayer.visible : false
    const pathVis = pathLayer ? pathLayer.visible : false
    const arcVis = arcLayer ? arcLayer.visible : false

    try {
      if (ghostLayer) ghostLayer.visible = false
      if (backgroundLayer) backgroundLayer.visible = true
      if (pathLayer) pathLayer.visible = true
      if (arcLayer) arcLayer.visible = true

      // Convert from mm / mathematical Y-up to SVG pixels Y-down.
      const exportLayers = [backgroundLayer, pathLayer, arcLayer].filter(Boolean)
      exportLayers.forEach(function (layer) {
        layer.scale(scaleFac, -scaleFac, scalePoint)
      })
      const svg = project.exportSVG({ asString: true, bounds: 'content' })
      exportLayers.forEach(function (layer) {
        layer.scale(scaleFacInv, -scaleFacInv, scalePoint)
      })
      return svg || ''
    } finally {
      if (backgroundLayer) backgroundLayer.visible = bgVis
      if (ghostLayer) ghostLayer.visible = ghostVis
      if (pathLayer) pathLayer.visible = pathVis
      if (arcLayer) arcLayer.visible = arcVis
      paper.view.update()
    }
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
    defaultGcodeFileName: defaultGcodeFileName,
    defaultSvgFileName: defaultSvgFileName,
    getState: function () {
      return {
        gcode: gcode,
        stats: stats,
        settings: getSettings(),
        fileName: fileName,
        hasSource: !!source
      }
    }
  }
})(window)
