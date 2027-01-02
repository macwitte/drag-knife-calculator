/* global THREE */
(function (global) {
  'use strict'

  const DEG2RAD = Math.PI / 180

  // Path colours. Each kind of tool movement gets its own colour so the
  // programmed cutter path and the final blade-tip cut path stay
  // distinguishable in the 3D simulator.
  const COLORS = {
    pivotCut: 0x38bdf8,     // programmed XY pivot path while cutting
    leadIn: 0xa78bfa,       // lead-in pivot path overlay
    leadOut: 0x14b8a6,      // lead-out pivot path overlay
    pivotSwivel: 0xfb923c,  // corner swivel drag arcs
    rapid: 0x94a3b8,        // lifted rapid repositioning (dashed)
    zMove: 0x64748b,        // plunge / retract moves
    trail: 0x4ade80,        // final cut path (blade tip trail)
    artwork: 0xe2e8f0,      // reference artwork
    heading: 0xfbbf24,      // knife heading pointer
    pivotDrop: 0xf97316     // vertical guide from pivot centre to material plane
  }

  // Display slowdown while the blade swivels on a corner. The real swivel
  // takes only milliseconds at normal feed rates, which is too fast to see
  // the knife rotate; playing turn moves slower makes the rotation visible
  // without changing the simulated path or the G-code.
  const SWIVEL_SLOWDOWN = 0.12
  const Z_EPS = 1e-6
  const CONTACT_PENETRATION = 1e-3

  let initialized = false
  let failed = false
  let active = false
  let container = null
  let canvas = null
  let renderer = null
  let scene = null
  let camera = null
  let modelGroup = null

  let materialW = 100
  let materialH = 100
  let materialThickness = 0.5
  let materialSizeKey = ''

  let moves = []
  let totalDuration = 0
  let currentTime = 0
  let playing = false
  let speed = 1
  let lastFrame = 0
  let rafId = null

  let trailGeometry = null
  let trailMaterial = null
  let trailEndTimes = []
  let trailCount = 0
  let pathCounts = { cut: 0, swivel: 0, rapid: 0, z: 0 }
  let simWarnings = []
  let airSwivelCount = 0
  let currentSnapshot = null

  // World Y heights of the path overlays above the material top surface.
  // The cut path and final trail sit just above the material, the swivel drag
  // arcs above the cut path and the final trail above everything else so the
  // green cut line stays visible on top of the pivot path.
  let yPivot = 0.06
  let ySwivel = 0.12
  let yTrail = 0.16

  let followKnife = false
  let savedCamera = null

  let knifeGroup = null
  let pivotRing = null
  let pivotDropLine = null
  let tipSurfaceMarker = null
  let settings = {
    knife_size: 0.35,
    blade_width: 0.6,
    blade_length: 24,
    cut_depth: 0,
    feed_rate: 2540,
    feed_rate_z: 762,
    line_width_3d: 0
  }

  const cameraState = {
    yaw: 0.68,
    pitch: 0.82,
    dist: 300,
    target: new THREE.Vector3(50, 0, -50)
  }

  const dom = {}

  function init () {
    if (initialized || failed) return !failed
    container = document.getElementById('threeArea')
    canvas = document.getElementById('simCanvas')
    if (!container || !canvas) return false

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setClearColor(0x0b1322, 1)
    } catch (err) {
      failed = true
      console.error('WebGL init failed:', err)
      var emptyEl = document.getElementById('simEmpty')
      if (emptyEl) emptyEl.textContent = '3D preview is unavailable (WebGL could not be initialized).'
      return false
    }

    scene = new THREE.Scene()
    // A close near plane is not needed (the closest zoom is 2 mm) and a
    // larger one keeps the depth buffer precise enough to separate the
    // slightly raised path ribbons from the material surface.
    camera = new THREE.PerspectiveCamera(42, 1, 0.5, 10000)

    const hemi = new THREE.HemisphereLight(0xcfe5ff, 0x0a1220, 1.15)
    scene.add(hemi)
    const key = new THREE.DirectionalLight(0xffffff, 1.7)
    key.position.set(180, 380, 220)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x7dd3fc, 0.55)
    fill.position.set(-220, 160, -180)
    scene.add(fill)

    modelGroup = new THREE.Group()
    scene.add(modelGroup)

    dom.empty = document.getElementById('simEmpty')
    dom.hudMode = document.getElementById('simHudMode')
    dom.hudPos = document.getElementById('simHudPos')
    dom.hudTip = document.getElementById('simHudTip')
    dom.hudHeading = document.getElementById('simHudHeading')
    dom.play = document.getElementById('simPlay')
    dom.restart = document.getElementById('simRestart')
    dom.slider = document.getElementById('simSlider')
    dom.time = document.getElementById('simTime')
    dom.speed = document.getElementById('simSpeed')
    dom.resetView = document.getElementById('simViewReset')
    dom.follow = document.getElementById('simFollow')
    dom.warning = document.getElementById('simWarning')

    bindDomEvents()
    bindOrbitEvents()
    initialized = true
    if (active) {
      resize()
      ensureLoop()
    }
    return true
  }

  function bindDomEvents () {
    if (dom.play) {
      dom.play.addEventListener('click', function () {
        if (playing) pause()
        else play()
      })
    }
    if (dom.restart) {
      dom.restart.addEventListener('click', function () {
        const wasPlaying = playing
        currentTime = 0
        playing = false
        updateSimulation()
        if (wasPlaying) play()
      })
    }
    if (dom.slider) {
      dom.slider.addEventListener('input', function () {
        if (!totalDuration) return
        playing = false
        updatePlayButton()
        currentTime = (Number(dom.slider.value) / 1000) * totalDuration
        updateSimulation()
      })
      dom.slider.addEventListener('wheel', function (e) {
        e.preventDefault()
        if (!totalDuration) return
        const deltaY = e.deltaMode === 1
          ? e.deltaY * 16
          : (e.deltaMode === 2 ? e.deltaY * 320 : e.deltaY)
        if (!Number.isFinite(deltaY) || deltaY === 0) return
        // One wheel notch (~100 px) moves 1/1000 of the cut. Holding Shift
        // reduces that by another factor of ten for fine positioning.
        const units = (deltaY / 100) * (e.shiftKey ? 0.1 : 1)
        const currentSlider = (currentTime / totalDuration) * 1000
        const nextSlider = Math.max(0, Math.min(1000, currentSlider + units))
        playing = false
        updatePlayButton()
        currentTime = (nextSlider / 1000) * totalDuration
        updateSimulation()
      }, { passive: false })
    }
    if (dom.speed) {
      speed = parseFloat(dom.speed.value) || 1
      dom.speed.addEventListener('change', function () {
        speed = parseFloat(dom.speed.value) || 1
      })
    }
    if (dom.resetView) {
      dom.resetView.addEventListener('click', function () {
        fitCamera()
      })
    }
    if (dom.follow) {
      dom.follow.addEventListener('click', function () {
        setFollowKnife(!followKnife)
      })
    }
  }

  // Current cutter/nozzle pivot position projected on the material plane.
  function currentCutterPivot () {
    const planeY = 0.02
    if (currentSnapshot && Number.isFinite(currentSnapshot.x) && Number.isFinite(currentSnapshot.y)) {
      return new THREE.Vector3(currentSnapshot.x, planeY, -currentSnapshot.y)
    }
    return cameraState.target.clone()
  }

  // Move the orbit centre to the cutter nozzle pivot without changing the
  // current camera view. Subsequent orbit drags then rotate around the cutter.
  function setOrbitCentreToCutter () {
    if (!camera) return
    const point = currentCutterPivot()
    const camPos = camera.position.clone()
    const offset = camPos.sub(point)
    const dist = Math.max(offset.length(), 0.001)
    cameraState.target.copy(point)
    cameraState.dist = Math.max(2, Math.min(20000, dist))
    cameraState.pitch = Math.max(0.06, Math.min(Math.PI / 2 - 0.02, Math.asin(Math.max(-1, Math.min(1, offset.y / dist)))))
    cameraState.yaw = Math.atan2(offset.x, offset.z)
    applyCamera()
    if (!playing) render()
  }

  function bindOrbitEvents () {
    if (!canvas) return
    let dragging = false
    let panning = false
    let lastX = 0
    let lastY = 0

    canvas.addEventListener('contextmenu', function (e) { e.preventDefault() })
    canvas.addEventListener('mousedown', function (e) {
      // Stop Chromium's middle-click autoscroll when using the wheel button
      // as the "orbit around cutter" gesture.
      if (e.button === 1) e.preventDefault()
    })
    canvas.addEventListener('auxclick', function (e) {
      if (e.button === 1) e.preventDefault()
    })
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true
      const orbitCutter = e.button === 1
      panning = !orbitCutter && (e.button === 2 || e.shiftKey)
      if (orbitCutter) {
        e.preventDefault()
        setOrbitCentreToCutter()
      }
      lastX = e.clientX
      lastY = e.clientY
      canvas.setPointerCapture(e.pointerId)
      canvas.classList.add('grabbing')
    })
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      if (panning) {
        const right = new THREE.Vector3()
        const up = new THREE.Vector3()
        camera.matrixWorld.extractBasis(right, up, new THREE.Vector3())
        const scale = cameraState.dist * 0.0018
        cameraState.target.addScaledVector(right, -dx * scale)
        cameraState.target.addScaledVector(up, dy * scale)
      } else {
        cameraState.yaw -= dx * 0.008
        cameraState.pitch = Math.max(0.06, Math.min(Math.PI / 2 - 0.02, cameraState.pitch + dy * 0.006))
      }
      applyCamera()
      if (!playing) render()
    })
    function endPointer (e) {
      if (!dragging) return
      dragging = false
      canvas.classList.remove('grabbing')
      try { canvas.releasePointerCapture(e.pointerId) } catch (err) { /* ignore */ }
    }
    canvas.addEventListener('pointerup', endPointer)
    canvas.addEventListener('pointercancel', endPointer)
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault()
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : (e.deltaMode === 2 ? e.deltaY * 320 : e.deltaY)
      const factor = Math.max(0.5, Math.min(2, Math.exp(delta * 0.0012)))
      const newDist = Math.max(2, Math.min(20000, cameraState.dist * factor))
      const appliedFactor = newDist / cameraState.dist

      if (!followKnife && camera) {
        // Zoom towards the point under the mouse, not the screen centre.
        // Scale the orbit target and distance together about the point where
        // the mouse ray crosses the plane through the current target; that
        // point then stays under the cursor while the camera moves closer.
        const rect = canvas.getBoundingClientRect()
        if (rect.width > 0 && rect.height > 0) {
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          )
          const raycaster = new THREE.Raycaster()
          raycaster.setFromCamera(ndc, camera)
          const viewDir = new THREE.Vector3()
          camera.getWorldDirection(viewDir)
          const zoomPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(viewDir, cameraState.target)
          const point = new THREE.Vector3()
          if (raycaster.ray.intersectPlane(zoomPlane, point)) {
            const offset = cameraState.target.clone().sub(point).multiplyScalar(appliedFactor)
            cameraState.target.copy(point.add(offset))
          }
        }
      }

      cameraState.dist = newDist
      applyCamera()
      if (!playing) render()
    }, { passive: false })
  }

  function applyCamera () {
    if (!camera) return
    const cp = Math.cos(cameraState.pitch)
    const sp = Math.sin(cameraState.pitch)
    const sy = Math.sin(cameraState.yaw)
    const cy = Math.cos(cameraState.yaw)
    camera.position.set(
      cameraState.target.x + cameraState.dist * cp * sy,
      cameraState.target.y + cameraState.dist * sp,
      cameraState.target.z + cameraState.dist * cp * cy
    )
    camera.lookAt(cameraState.target)
  }

  function syncFollowButton () {
    if (!dom.follow) return
    dom.follow.classList.toggle('active', followKnife)
    dom.follow.setAttribute('aria-pressed', followKnife ? 'true' : 'false')
  }

  function fitCamera () {
    if (!camera) return
    followKnife = false
    savedCamera = null
    syncFollowButton()
    const thick = Math.max(0.5, materialThickness)
    const radius = 0.5 * Math.sqrt(materialW * materialW + materialH * materialH + thick * thick)
    const aspect = camera.aspect || 1.5
    const vFov = camera.fov * DEG2RAD
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
    const effective = Math.min(vFov, hFov)
    cameraState.dist = Math.max(5, (radius / Math.sin(effective / 2)) * 0.95)
    cameraState.target.set(materialW / 2, Math.min(materialH, materialW) * 0.02, -materialH / 2)
    cameraState.yaw = 0.62
    cameraState.pitch = 0.76
    applyCamera()
    if (!playing) render()
  }

  function setFollowKnife (flag) {
    flag = !!flag
    if (flag === followKnife) return
    if (flag) {
      savedCamera = {
        yaw: cameraState.yaw,
        pitch: cameraState.pitch,
        dist: cameraState.dist,
        target: cameraState.target.clone()
      }
      followKnife = true
      const bladeLen = Math.max(Number(settings.blade_length) || 24, 4)
      cameraState.dist = Math.max(bladeLen * 2.35, 16)
      cameraState.pitch = 0.72
      cameraState.yaw = 0.85
      syncFollowButton()
      updateSimulation()
      applyCamera()
      if (!playing) render()
    } else {
      followKnife = false
      syncFollowButton()
      if (savedCamera) {
        cameraState.yaw = savedCamera.yaw
        cameraState.pitch = savedCamera.pitch
        cameraState.dist = savedCamera.dist
        cameraState.target.copy(savedCamera.target)
        savedCamera = null
        applyCamera()
        if (!playing) render()
      }
    }
  }

  function resize () {
    if (!initialized || !container || !renderer) return
    const w = Math.max(container.clientWidth || 0, 10)
    const h = Math.max(container.clientHeight || 0, 10)
    renderer.setSize(w, h, false)
    if (camera) {
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    if (!playing) render()
  }

  function setActive (flag) {
    active = !!flag
    if (active && initialized) {
      resize()
      ensureLoop()
    } else {
      playing = false
      updatePlayButton()
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
    }
  }

  function ensureLoop () {
    if (!initialized || !active) return
    if (rafId) return
    lastFrame = performance.now()
    rafId = requestAnimationFrame(tick)
  }

  function tick (now) {
    rafId = null
    if (!active || !initialized) return
    const dt = Math.min((now - lastFrame) / 1000, 0.1)
    lastFrame = now
    if (playing && totalDuration > 0) {
      const foundNow = findMoveAtTime(currentTime)
      const slow = foundNow && foundNow.move.type === 'turn' && foundNow.move.contact ? SWIVEL_SLOWDOWN : 1
      currentTime += dt * speed * slow
      if (currentTime >= totalDuration) {
        currentTime = totalDuration
        playing = false
        updatePlayButton()
      }
      updateSimulation()
    }
    renderer.render(scene, camera)
    rafId = requestAnimationFrame(tick)
  }

  function render () {
    if (!initialized || !renderer || !scene || !camera) return
    renderer.render(scene, camera)
  }

  function disposeObject (obj) {
    if (!obj) return
    obj.traverse(function (child) {
      if (child.geometry) child.geometry.dispose()
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach(function (m) { m.dispose() })
        } else {
          child.material.dispose()
        }
      }
    })
  }

  function clearModel () {
    if (!modelGroup) return
    while (modelGroup.children.length) {
      const child = modelGroup.children.pop()
      disposeObject(child)
    }
    trailGeometry = null
    trailMaterial = null
    trailEndTimes = []
    trailCount = 0
    knifeGroup = null
    pivotRing = null
    pivotDropLine = null
    tipSurfaceMarker = null
    moves = []
    totalDuration = 0
    currentTime = 0
    playing = false
    currentSnapshot = null
    updatePlayButton()
  }

  function makeLineSegments (positions, color, opacity) {
    if (!positions.length) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    const mat = new THREE.LineBasicMaterial({
      color: color,
      transparent: opacity < 1,
      opacity: opacity,
      depthWrite: opacity >= 1
    })
    return new THREE.LineSegments(geo, mat)
  }

  // G-code Z=0 is the cut-depth reference (normally the bottom of the
  // material); the top of the sheet is at Z = material_thickness. World Y=0
  // is the top surface of the rendered sheet.
  function machineZToWorldY (z) {
    return z - materialThickness
  }

  function refreshSimWarning (parsed) {
    const warnings = []
    const rot = Number(settings.rot_depth)
    const cut = Number(settings.cut_depth)
    if (Number.isFinite(rot) && rot >= materialThickness - Z_EPS) {
      warnings.push('Rotation depth (' + rot.toFixed(2) +
        ' mm) is at or above the material top (' + materialThickness.toFixed(2) +
        ' mm). The lifted blade has no material to push against, so swivel arcs cannot rotate the blade. Keep Rotation Depth below Material Thickness.')
    }
    if (Number.isFinite(cut) && cut >= materialThickness - Z_EPS) {
      warnings.push('Cut depth (' + cut.toFixed(2) +
        ' mm) is at or above the material top (' + materialThickness.toFixed(2) +
        ' mm). The blade does not enter the material.')
    }
    if (parsed && parsed.airSwivelCount > 0 && !warnings.length) {
      warnings.push(parsed.airSwivelCount + ' swivel arc(s) are executed above the material and are simulated without blade rotation.')
    }
    simWarnings = warnings
    if (dom.warning) {
      if (warnings.length) {
        dom.warning.textContent = warnings.join(' ')
        dom.warning.classList.remove('hidden')
      } else {
        dom.warning.textContent = ''
        dom.warning.classList.add('hidden')
      }
    }
  }

  function setModel (data) {
    if (!initialized) {
      if (!init()) return
    }
    const gcode = data && data.gcode ? data.gcode : ''
    const stats = (data && data.stats) || {}
    settings = Object.assign({}, settings, (data && data.settings) || {})

    clearModel()

    const W = Number(stats.width) || 0
    const H = Number(stats.height) || 0
    materialThickness = Math.max(Number(settings.material_thickness) || 0.5, 0.05)

    if (!gcode || W <= 0 || H <= 0) {
      materialSizeKey = ''
      airSwivelCount = 0
      refreshSimWarning(null)
      if (dom.empty) {
        dom.empty.classList.remove('hidden')
        dom.empty.textContent = 'Load an SVG to run the 3D cut simulation.'
      }
      if (dom.slider) dom.slider.value = '0'
      if (dom.time) dom.time.textContent = '0:00 / 0:00'
      if (dom.hudMode) dom.hudMode.textContent = '—'
      if (dom.hudPos) dom.hudPos.textContent = '—'
      if (dom.hudTip) dom.hudTip.textContent = '—'
      if (dom.hudHeading) dom.hudHeading.textContent = '—'
      render()
      return
    }

    materialW = W
    materialH = H
    const sizeKey = W.toFixed(2) + 'x' + H.toFixed(2)
    const isNewSize = sizeKey !== materialSizeKey
    materialSizeKey = sizeKey

    const solverPolylines = data && data.solverPolylines && data.solverPolylines.length
      ? data.solverPolylines
      : null
    const parsed = parseGcode(gcode, settings, data.referencePolylines || [], W, H, solverPolylines)
    moves = parsed.moves
    totalDuration = parsed.totalDuration
    airSwivelCount = parsed.airSwivelCount || 0
    refreshSimWarning(parsed)

    buildMaterial()
    buildReference(data.referencePolylines || [])
    buildPlannedToolpath()
    buildLeadOverlays(data.leadOverlays || null)
    buildTrail()
    buildKnifeModel()

    if (dom.empty) dom.empty.classList.add('hidden')
    if (isNewSize || !camera) {
      fitCamera()
    }
    currentTime = 0
    playing = false
    updatePlayButton()
    updateSimulation()
    resize()
  }

  function buildMaterial () {
    const visualThickness = Math.max(materialThickness || 0.5, 0.05)
    const boxGeo = new THREE.BoxGeometry(materialW, visualThickness, materialH)
    const boxMat = new THREE.MeshStandardMaterial({
      color: 0x16253c,
      roughness: 0.86,
      metalness: 0.06,
      transparent: true,
      // Slightly translucent so the blade tip is visible at the bottom of
      // the cut instead of being hidden by the opaque sheet.
      opacity: 0.72,
      depthWrite: false
    })
    const sheet = new THREE.Mesh(boxGeo, boxMat)
    sheet.position.set(materialW / 2, -visualThickness / 2, -materialH / 2)
    sheet.renderOrder = -10
    modelGroup.add(sheet)

    const edgeGeo = new THREE.EdgesGeometry(boxGeo)
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x6b8fb5, transparent: true, opacity: 0.85 })
    const edges = new THREE.LineSegments(edgeGeo, edgeMat)
    edges.position.copy(sheet.position)
    modelGroup.add(edges)

    // Subtle top grid on the material.
    const gridStep = materialW > 600 || materialH > 600 ? 50 : (materialW > 200 || materialH > 200 ? 20 : 10)
    const gridPositions = []
    for (let gx = gridStep; gx < materialW - 1e-6; gx += gridStep) {
      gridPositions.push(gx, 0.012, 0, gx, 0.012, -materialH)
    }
    for (let gy = gridStep; gy < materialH - 1e-6; gy += gridStep) {
      gridPositions.push(0, 0.012, -gy, materialW, 0.012, -gy)
    }
    const grid = makeLineSegments(gridPositions, 0x3e5f88, 0.5)
    if (grid) modelGroup.add(grid)

    // Origin marker at machine (0, 0).
    const originSize = Math.max(Math.min(materialW, materialH) * 0.02, 0.8)
    const originGeo = new THREE.BoxGeometry(originSize, 0.12, originSize)
    const originMat = new THREE.MeshBasicMaterial({ color: 0xef4444 })
    const origin = new THREE.Mesh(originGeo, originMat)
    origin.position.set(originSize / 2, 0.06, -originSize / 2)
    modelGroup.add(origin)
  }

  function buildReference (polylines) {
    if (!polylines || !polylines.length) return
    const positions = []
    for (let p = 0; p < polylines.length; p++) {
      const line = polylines[p]
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]
        const b = line[i]
        positions.push(a[0], 0.02, -a[1], b[0], 0.02, -b[1])
      }
    }
    const ref = makeLineSegments(positions, COLORS.artwork, 0.5)
    if (ref) modelGroup.add(ref)
  }

  // Turn a flat list of world-space line segments (x1,y1,z1,x2,y2,z2,...)
  // into a flat triangle ribbon lying in the XZ plane at a fixed height.
  // Each input segment always produces exactly 6 vertices, so a draw range
  // can be advanced segment-by-segment for the growing cut trail.
  function buildRibbonGeometry (segments, width, y) {
    if (!segments || !segments.length) return null
    const half = Math.max(width, 0.01) / 2
    const positions = []
    for (let i = 0; i + 5 < segments.length; i += 6) {
      const ax = segments[i]
      const az = segments[i + 2]
      const bx = segments[i + 3]
      const bz = segments[i + 5]
      const dx = bx - ax
      const dz = bz - az
      const len = Math.hypot(dx, dz)
      let nx = 0
      let nz = 0
      if (len > 1e-9) {
        nx = (-dz / len) * half
        nz = (dx / len) * half
      }
      // Two triangles per segment (a-, a+, b+) and (a-, b+, b-).
      positions.push(
        ax - nx, y, az - nz,
        ax + nx, y, az + nz,
        bx + nx, y, bz + nz,
        ax - nx, y, az - nz,
        bx + nx, y, bz + nz,
        bx - nx, y, bz - nz
      )
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    return geo
  }

  function makeRibbon (segments, width, color, opacity, y, renderOrder) {
    const geo = buildRibbonGeometry(segments, width, y)
    if (!geo) return null
    const mat = new THREE.MeshBasicMaterial({
      color: color,
      transparent: opacity < 1,
      opacity: opacity,
      side: THREE.DoubleSide,
      depthWrite: false
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = renderOrder || 0
    return mesh
  }

  function makeDashedSegments (positions, color, opacity, dashSize, gapSize) {
    if (!positions.length) return null
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    const mat = new THREE.LineDashedMaterial({
      color: color,
      transparent: opacity < 1,
      opacity: opacity,
      dashSize: dashSize,
      gapSize: gapSize,
      depthWrite: false
    })
    const line = new THREE.LineSegments(geo, mat)
    line.computeLineDistances()
    line.frustumCulled = false
    return line
  }

  function configured3DLineWidth () {
    const value = Number(settings.line_width_3d)
    return Number.isFinite(value) && value > 0 ? Math.max(value, 0.02) : 0
  }

  function buildPlannedToolpath () {
    const rapidPos = []
    const cutPos = []
    const turnPos = []
    const zPos = []

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i]
      if (m.type === 'rapid') {
        addMoveSegments(m, rapidPos, 0.0)
      } else if (m.type === 'z') {
        addMoveSegments(m, zPos, 0.0)
      } else if (m.type === 'turn') {
        addMoveSegments(m, turnPos, 0.0)
      } else {
        addMoveSegments(m, cutPos, 0.0)
      }
    }

    const maxDim = Math.max(materialW, materialH, 1)
    const configuredWidth = configured3DLineWidth()
    // 0 = automatic: keep the toolpath ribbons very fine so the artwork and
    // knife stay readable even when zoomed in with Follow Knife.
    const pivotWidth = configuredWidth || Math.max(0.12, maxDim * 0.0015)
    const swivelWidth = pivotWidth
    trailWidth = Math.max(configuredWidth ? 0.01 : 0.08, pivotWidth * 0.55)

    const rapid = makeDashedSegments(
      rapidPos, COLORS.rapid, 0.62,
      Math.max(1.4, maxDim * 0.022), Math.max(0.9, maxDim * 0.014)
    )
    const zLines = makeLineSegments(zPos, COLORS.zMove, 0.42)
    const turns = makeRibbon(turnPos, swivelWidth, COLORS.pivotSwivel, 0.96, ySwivel, 5)
    const cuts = makeRibbon(cutPos, pivotWidth, COLORS.pivotCut, 0.95, yPivot, 2)
    if (rapid) modelGroup.add(rapid)
    if (zLines) modelGroup.add(zLines)
    if (turns) modelGroup.add(turns)
    if (cuts) modelGroup.add(cuts)

    pathCounts = {
      cut: Math.floor(cutPos.length / 6),
      swivel: Math.floor(turnPos.length / 6),
      rapid: Math.floor(rapidPos.length / 6),
      z: Math.floor(zPos.length / 6)
    }
  }

  function buildLeadOverlays (overlays) {
    if (!overlays) return
    const maxDim = Math.max(materialW, materialH, 1)
    const configuredWidth = configured3DLineWidth()
    const width = configuredWidth
      ? Math.max(0.02, configuredWidth * 1.33)
      : Math.max(0.18, maxDim * 0.002)
    const y = yPivot + 0.02
    function addLines (lines, color, renderOrder) {
      if (!lines || !lines.length) return
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li]
        if (!line || line.length < 2) continue
        const segs = []
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1]
          const b = line[i]
          if (!a || !b) continue
          segs.push(a[0], 0, -a[1], b[0], 0, -b[1])
        }
        if (!segs.length) continue
        const mesh = makeRibbon(segs, width, color, 1.0, y, renderOrder)
        if (mesh) modelGroup.add(mesh)
      }
    }
    addLines(overlays.leadIns, COLORS.leadIn, 6)
    addLines(overlays.leadOuts, COLORS.leadOut, 7)
  }

  function addMoveSegments (m, arr, lift) {
    if (m.points && m.points.length > 1) {
      for (let i = 1; i < m.points.length; i++) {
        const a = m.points[i - 1]
        const b = m.points[i]
        arr.push(a.x, a.z + lift, -a.y, b.x, b.z + lift, -b.y)
      }
    } else {
      arr.push(
        m.start.x, m.start.z + lift, -m.start.y,
        m.end.x, m.end.z + lift, -m.end.y
      )
    }
  }

  let trailData = []
  let trailWidth = 0.45

  function buildTrail () {
    if (!trailCount) return
    trailGeometry = buildRibbonGeometry(trailData, trailWidth, yTrail)
    if (!trailGeometry) return
    trailGeometry.setDrawRange(0, 0)
    trailMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.trail,
      transparent: true,
      opacity: 1,
      side: THREE.DoubleSide,
      depthWrite: false
    })
    const trailLine = new THREE.Mesh(trailGeometry, trailMaterial)
    trailLine.frustumCulled = false
    // Trails are drawn in the transparent pass; keep this above the planned
    // path ribbons so the final cut path is never hidden by the pivot path.
    trailLine.renderOrder = 10
    modelGroup.add(trailLine)
  }

  function buildKnifeModel () {
    const L = Math.max(Number(settings.knife_size) || 0.35, 0.05)
    const bladeWidth = Math.max(Number(settings.blade_width) || 0.6, 0.1)
    const bladeLength = Math.max(Number(settings.blade_length) || 24, 4)
    const minDim = Math.max(Math.min(materialW, materialH), 10)
    const visualRadius = Math.max(bladeWidth * 0.55, minDim * 0.009)
    const handleRadius = Math.max(bladeWidth * 1.05, minDim * 0.014)

    const group = new THREE.Group()
    group.position.set(0, 0, 0)

    const metalMat = new THREE.MeshStandardMaterial({ color: 0xdbe7f5, roughness: 0.35, metalness: 0.75 })
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.55, emissive: 0x1e293b })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 })
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35, metalness: 0.25, emissive: 0x7c2d12, emissiveIntensity: 0.6 })

    // Tip cone at local (-L, 0, 0), pointing down to y = 0.
    const tipHeight = Math.max(bladeLength * 0.14, 2.2)
    const tipGeo = new THREE.ConeGeometry(visualRadius * 0.9, tipHeight, 12)
    tipGeo.rotateZ(Math.PI)
    const tip = new THREE.Mesh(tipGeo, bladeMat)
    tip.position.set(-L, tipHeight / 2, 0)
    group.add(tip)

    // Blade arm connecting the trailing tip to the swivel pivot.
    const armStart = new THREE.Vector3(-L, tipHeight * 0.72, 0)
    const armEnd = new THREE.Vector3(0, bladeLength * 0.32, 0)
    group.add(makeCylinderBetween(armStart, armEnd, visualRadius * 0.42, metalMat))

    // Swivel hub / pivot axis at local (0, 0, 0).
    const hubBottom = new THREE.Vector3(0, bladeLength * 0.12, 0)
    const hubTop = new THREE.Vector3(0, bladeLength * 0.46, 0)
    group.add(makeCylinderBetween(hubBottom, hubTop, handleRadius * 1.25, metalMat))
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(handleRadius * 1.32, handleRadius * 1.32, bladeLength * 0.055, 24), accentMat)
    ring.position.set(0, bladeLength * 0.2, 0)
    group.add(ring)

    // Upper body / handle.
    const handleBottom = new THREE.Vector3(0, bladeLength * 0.44, 0)
    const handleTop = new THREE.Vector3(0, bladeLength, 0)
    group.add(makeCylinderBetween(handleBottom, handleTop, handleRadius, darkMat))
    const cap = new THREE.Mesh(new THREE.SphereGeometry(handleRadius, 16, 12), accentMat)
    cap.position.copy(handleTop)
    group.add(cap)

    // Prominent heading pointer on top of the handle. The real trailing
    // offset (knife_size) can be below a millimetre, so without this amber
    // arrow the swivel rotation of the knife would be almost invisible.
    const pointerLen = Math.max(handleRadius * 3.2, bladeLength * 0.26)
    const pointerMat = new THREE.MeshStandardMaterial({
      color: COLORS.heading,
      roughness: 0.35,
      metalness: 0.25,
      emissive: 0x78350f,
      emissiveIntensity: 0.55
    })
    const pointerY = bladeLength * 0.92
    const pointerShaft = new THREE.Mesh(
      new THREE.BoxGeometry(pointerLen * 0.72, Math.max(bladeLength * 0.02, 0.25), Math.max(handleRadius * 0.42, 0.35)),
      pointerMat
    )
    pointerShaft.position.set(-pointerLen * 0.36, pointerY, 0)
    group.add(pointerShaft)
    const pointerGeo = new THREE.ConeGeometry(Math.max(handleRadius * 0.5, 0.55), pointerLen * 0.3, 4)
    pointerGeo.rotateZ(Math.PI / 2)
    const pointerHead = new THREE.Mesh(pointerGeo, pointerMat)
    pointerHead.position.set(-pointerLen * 0.85, pointerY, 0)
    group.add(pointerHead)

    knifeGroup = group
    modelGroup.add(group)

    // X-ray ring on the sheet top that mirrors the blade tip XY. This keeps
    // the cut point visible on the material surface when the tip is buried
    // at full cut depth.
    const topR = Math.max(visualRadius * 0.9, 0.32)
    const topGeo = new THREE.RingGeometry(topR * 0.85, topR * 1.12, 20)
    topGeo.rotateX(-Math.PI / 2)
    const topMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false
    })
    tipSurfaceMarker = new THREE.Mesh(topGeo, topMat)
    tipSurfaceMarker.position.set(0, 0.2, 0)
    tipSurfaceMarker.renderOrder = 11
    modelGroup.add(tipSurfaceMarker)

    // Thin vertical guide from the cutter/pivot centre down to the material
    // plane. A slim cylinder reads clearly in 3D (WebGL lines are capped at
    // 1 px); it is positioned and scaled in updateSimulation.
    const dropRadius = Math.max(handleRadius * 0.07, 0.09)
    const dropGeo = new THREE.CylinderGeometry(dropRadius, dropRadius, 1, 6)
    const dropMat = new THREE.MeshBasicMaterial({
      color: COLORS.pivotDrop,
      transparent: true,
      opacity: 0.95,
      // Depth-tested so the guide is hidden behind the cutter nozzle/hub and
      // only becomes visible below it.
      depthTest: true,
      depthWrite: false
    })
    pivotDropLine = new THREE.Mesh(dropGeo, dropMat)
    pivotDropLine.frustumCulled = false
    pivotDropLine.renderOrder = 12
    modelGroup.add(pivotDropLine)

    // Pivot position ring on the material top surface.
    const ringOuter = Math.max(handleRadius * 2.4, 1.15)
    const ringInner = ringOuter - Math.max(handleRadius * 0.16, 0.09)
    const ringGeo = new THREE.RingGeometry(ringInner, ringOuter, 28)
    ringGeo.rotateX(-Math.PI / 2)
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    pivotRing = new THREE.Mesh(ringGeo, ringMat)
    pivotRing.position.set(0, 0.08, 0)
    modelGroup.add(pivotRing)
  }

  function makeCylinderBetween (start, end, radius, material) {
    const dir = end.clone().sub(start)
    const len = dir.length()
    const geo = new THREE.CylinderGeometry(radius, radius, len, 14)
    const mesh = new THREE.Mesh(geo, material)
    mesh.position.copy(start).add(end).multiplyScalar(0.5)
    if (len > 1e-6) {
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    }
    return mesh
  }

  // ---------------------------------------------------------------------
  // Contour-following blade solver
  //
  // A drag knife has a free-swivelling trailing blade. Its tip is always L
  // (knife offset) away from the programmed pivot point, but the pivot XY is
  // offset from the contour. Instead of trusting the G-code segment direction
  // to guess the heading, we search the actual artwork contour for the point
  // that is exactly L away from the current pivot point. That point is the
  // blade tip; the heading is the direction from the tip to the pivot. The
  // search starts from the previous tip/heading and is restricted to points
  // "behind" the direction of travel, so the blade trails the pivot as a
  // caster would. At a corner the pivot orbits the corner and the only
  // contour point at distance L is the corner itself, so the tip stays pinned
  // there while the blade turns (a valid corner swivel arc).
  // ---------------------------------------------------------------------
  function applyContourSolver (moves, st, referencePolylines, W, H, useCutContours) {
    const L = Math.max(Number(st.knife_size) || 0.35, 0)
    if (!(L > 1e-6) || !moves.length) return

    const segments = []
    let polySeq = 0
    function addPolyline (line) {
      if (!line || line.length < 2) return
      const polyId = polySeq++
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]
        const b = line[i]
        const ax = Number(a[0]); const ay = Number(a[1])
        const bx = Number(b[0]); const by = Number(b[1])
        if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by)) continue
        const segLen = Math.hypot(bx - ax, by - ay)
        if (segLen < 1e-9) continue
        segments.push({
          ax: ax, ay: ay, bx: bx, by: by,
          tx: (bx - ax) / segLen, ty: (by - ay) / segLen,
          minx: Math.min(ax, bx), maxx: Math.max(ax, bx),
          miny: Math.min(ay, by), maxy: Math.max(ay, by),
          polyId: polyId
        })
      }
    }

    if (referencePolylines && referencePolylines.length) {
      for (let i = 0; i < referencePolylines.length; i++) addPolyline(referencePolylines[i])
    }
    if (!useCutContours && st.cut_border && W > 0 && H > 0) {
      addPolyline([[0, 0], [W, 0], [W, H], [0, H], [0, 0]])
    }
    // The optional initial alignment cut outside the sheet is a cut line as
    // well. The pivot travels horizontally at y = -Below; the trailing blade
    // tip (L behind the pivot) cuts the same line shifted left by L.
    const alignEnabled = st.initial_align_enabled !== false
    const rawAlignX = Number(st.initial_align_x)
    const rawAlignBelow = Number(st.initial_align_below)
    const rawAlignLength = Number(st.initial_align_length)
    const alignX = Number.isFinite(rawAlignX) ? rawAlignX : 0
    const alignBelow = Number.isFinite(rawAlignBelow) ? Math.max(rawAlignBelow, 0) : (1 + L)
    const alignLength = Number.isFinite(rawAlignLength) ? Math.max(rawAlignLength, 0) : 4 * L
    if (alignEnabled && alignLength > 1e-9) {
      addPolyline([
        [alignX - L, -alignBelow],
        [alignX + alignLength - L, -alignBelow]
      ])
    }
    if (!segments.length) return

    const TOL = 0.06
    const cellSize = Math.max(L * 2, 1)
    const grid = new Map()
    for (let si = 0; si < segments.length; si++) {
      const s = segments[si]
      s.id = si
      const ix0 = Math.floor((s.minx - TOL) / cellSize)
      const ix1 = Math.floor((s.maxx + TOL) / cellSize)
      const iy0 = Math.floor((s.miny - TOL) / cellSize)
      const iy1 = Math.floor((s.maxy + TOL) / cellSize)
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iy = iy0; iy <= iy1; iy++) {
          const k = ix + ',' + iy
          let arr = grid.get(k)
          if (!arr) { arr = []; grid.set(k, arr) }
          arr.push(s)
        }
      }
    }

    function candidates (px, py) {
      const hits = []
      const ix0 = Math.floor((px - L - TOL) / cellSize)
      const ix1 = Math.floor((px + L + TOL) / cellSize)
      const iy0 = Math.floor((py - L - TOL) / cellSize)
      const iy1 = Math.floor((py + L + TOL) / cellSize)
      let seen = null
      const useSeen = (ix1 - ix0 + 1) * (iy1 - iy0 + 1) > 1
      if (useSeen) seen = new Set()
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iy = iy0; iy <= iy1; iy++) {
          const arr = grid.get(ix + ',' + iy)
          if (!arr) continue
          for (let k = 0; k < arr.length; k++) {
            const s = arr[k]
            if (seen) {
              if (seen.has(s.id)) continue
              seen.add(s.id)
            }
            const dx = s.bx - s.ax
            const dy = s.by - s.ay
            const a = dx * dx + dy * dy
            if (a < 1e-12) continue
            const fx = s.ax - px
            const fy = s.ay - py
            const b = 2 * (fx * dx + fy * dy)
            const c = fx * fx + fy * fy - L * L
            const disc = b * b - 4 * a * c
            let found = false
            if (disc >= 0) {
              const sq = Math.sqrt(disc)
              const t1 = (-b - sq) / (2 * a)
              const t2 = (-b + sq) / (2 * a)
              const ts = [t1, t2]
              for (let ti = 0; ti < 2; ti++) {
                let t = ts[ti]
                if (t < -1e-5 || t > 1 + 1e-5) continue
                t = Math.max(0, Math.min(1, t))
                hits.push({ x: s.ax + dx * t, y: s.ay + dy * t, polyId: s.polyId, tanX: s.tx, tanY: s.ty })
                found = true
              }
            }
            if (!found) {
              // G-code rounds XY to 0.001 mm, so the exact circle may miss a
              // contour vertex by a few microns. Fall back to the closest
              // point on the segment when it is within tolerance of L.
              let t = -(fx * dx + fy * dy) / a
              t = Math.max(0, Math.min(1, t))
              const qx = s.ax + dx * t
              const qy = s.ay + dy * t
              const d = Math.hypot(qx - px, qy - py)
              if (Math.abs(d - L) <= TOL) hits.push({ x: qx, y: qy, polyId: s.polyId, tanX: s.tx, tanY: s.ty })
            }
          }
        }
      }
      return hits
    }

    function unwrapNear (angle, ref) {
      while (angle - ref > Math.PI) angle -= Math.PI * 2
      while (angle - ref < -Math.PI) angle += Math.PI * 2
      return angle
    }

    function travelDir (m, f, fallbackHeading) {
      if (m.arc) {
        const ang = m.arc.a0 + m.arc.sweep * f
        const sgn = m.arc.sweep >= 0 ? 1 : -1
        return { x: -Math.sin(ang) * sgn, y: Math.cos(ang) * sgn }
      }
      const dx = m.end.x - m.start.x
      const dy = m.end.y - m.start.y
      const len = Math.hypot(dx, dy)
      if (len < 1e-9) return { x: Math.cos(fallbackHeading), y: Math.sin(fallbackHeading) }
      return { x: dx / len, y: dy / len }
    }

    // Choose one target contour polyline for each continuous engaged cut
    // run. One run is exactly one converted path (the artwork or the sheet
    // border), so scoring the whole run prevents a local ambiguity - for
    // example where the artwork lies on the sheet border - from selecting
    // the wrong cut path.
    const runTarget = new Array(moves.length).fill(null)
    for (let ri = 0; ri < moves.length;) {
      const first = moves[ri]
      if (!(first.contact && first.type !== 'rapid')) { ri++; continue }
      let rj = ri
      while (rj < moves.length) {
        const mm = moves[rj]
        if (mm.type === 'rapid' || !mm.contact) break
        rj++
      }
      const tally = new Float64Array(polySeq)
      const counts = new Int32Array(polySeq)
      let nSamples = 0
      for (let k = ri; k < rj; k++) {
        const mm = moves[k]
        if (!(mm.type === 'cut' || mm.type === 'arcCut') || mm.duration <= 0) continue
        const len = mm.arc ? Math.abs(mm.arc.sweep) * mm.arc.r : Math.hypot(mm.end.x - mm.start.x, mm.end.y - mm.start.y)
        if (len <= 1e-9) continue
        for (let si = 1; si <= 3; si++) {
          const f = si / 4
          const pos = positionAtProgress(mm, f)
          const travel = travelDir(mm, f, 0)
          const predX = pos.x - L * travel.x
          const predY = pos.y - L * travel.y
          const hits = candidates(pos.x, pos.y)
          if (!hits.length) continue
          nSamples++
          const bestPerPoly = new Map()
          for (let ci = 0; ci < hits.length; ci++) {
            const c = hits[ci]
            // A valid trailing contact has the blade heading (tip -> pivot)
            // pointing forward along the contour tangent at the tip. This
            // stays reliable even when a large knife offset makes the
            // pivot path loop or self-intersect.
            const ux = (pos.x - c.x) / L
            const uy = (pos.y - c.y) / L
            const align = ux * c.tanX + uy * c.tanY
            const d = Math.hypot(c.x - predX, c.y - predY)
            const quality = (align >= 0 ? (1 - align) : (2 - align)) + d * 0.01
            const prev = bestPerPoly.get(c.polyId)
            if (prev === undefined || quality < prev) bestPerPoly.set(c.polyId, quality)
          }
          bestPerPoly.forEach(function (q, id) {
            tally[id] += q
            counts[id]++
          })
        }
      }
      let bestPoly = null
      let bestScore = Infinity
      if (nSamples > 0) {
        for (let p = 0; p < polySeq; p++) {
          if (!counts[p]) continue
          // Missing a sample on a candidate path is penalised heavily, so
          // the path that matches the complete run wins.
          const score = tally[p] + (nSamples - counts[p]) * 2
          if (score < bestScore) { bestScore = score; bestPoly = p }
        }
      }
      if (bestPoly !== null) {
        for (let k = ri; k < rj; k++) runTarget[k] = bestPoly
      }
      ri = rj
    }

    let prevHeading = 0
    let prevTip = null

    for (let mi = 0; mi < moves.length; mi++) {
      const m = moves[mi]
      const moveLen = m.arc ? Math.abs(m.arc.sweep) * m.arc.r : Math.hypot(m.end.x - m.start.x, m.end.y - m.start.y)
      const isCut = (m.type === 'cut' || m.type === 'arcCut') && m.contact && m.duration > 0 && moveLen > 1e-9

      if (isCut) {
        const sampleCount = Math.max(2, Math.min(96, Math.ceil(moveLen / 0.2) + 1))
        const samples = []
        let lastTip = prevTip
        let solvedAny = false
        // Lock the solver to the contour chosen for this cut run. Within the
        // move, keep the first sample's polyline for continuity.
        const forcedPoly = runTarget[mi]
        let selectedPoly = forcedPoly
        for (let si = 0; si < sampleCount; si++) {
          const f = si / (sampleCount - 1)
          const pos = positionAtProgress(m, f)
          const travel = travelDir(m, f, prevHeading)
          // Where the trailing tip should be if the pivot follows a cut line
          // offset by L along the direction of travel. This is the primary
          // criterion for choosing the right cut path among several nearby
          // contours, then continuity with the previous tip breaks ties.
          const predX = pos.x - L * travel.x
          const predY = pos.y - L * travel.y
          const allCands = candidates(pos.x, pos.y)
          const wantPoly = selectedPoly !== null ? selectedPoly : forcedPoly
          const cands = (wantPoly !== null && allCands.some(function (c) { return c.polyId === wantPoly }))
            ? allCands.filter(function (c) { return c.polyId === wantPoly })
            : allCands
          let best = null
          let bestScore = -Infinity
          // First pass: the heading (tip -> pivot) must point forward along
          // the contour tangent. This rejects the opposite branch at a tight
          // curve or where the pivot path has looped because of a large knife
          // offset. The second pass handles contours whose reference order is
          // reversed.
          for (let pass = 0; pass < 2 && !best; pass++) {
            for (let ci = 0; ci < cands.length; ci++) {
              const t = cands[ci]
              const ux = (pos.x - t.x) / L
              const uy = (pos.y - t.y) / L
              const align = ux * t.tanX + uy * t.tanY
              const travelAlign = ux * travel.x + uy * travel.y
              if (pass === 0) {
                if (align < 0.05) continue
              } else {
                if (align > -0.05) continue
              }
              // Positive alignment is the tangent; negative is only allowed
              // in the fallback pass. The direction of travel is a weaker
              // tie-breaker because it becomes unreliable when the pivot path
              // loops at large knife offsets.
              const dPred = Math.hypot(t.x - predX, t.y - predY)
              let score = Math.abs(align) * 2 + travelAlign * 0.25 - dPred * 0.02
              if (lastTip) {
                const d = Math.hypot(t.x - lastTip.x, t.y - lastTip.y)
                score -= Math.min(d, 4 * L) * 0.05
              }
              if (score > bestScore) { bestScore = score; best = t }
            }
          }
          if (best && selectedPoly === null) selectedPoly = best.polyId
          let h
          let tip
          if (best) {
            h = Math.atan2(pos.y - best.y, pos.x - best.x)
            tip = { x: best.x, y: best.y, z: pos.z }
            solvedAny = true
          } else {
            // No contour nearby (e.g. a freehand cut not in the artwork):
            // trail directly behind the direction of travel.
            h = Math.atan2(travel.y, travel.x)
            tip = { x: pos.x - L * Math.cos(h), y: pos.y - L * Math.sin(h), z: pos.z }
          }
          if (samples.length) h = unwrapNear(h, samples[samples.length - 1])
          samples.push(h)
          lastTip = { x: tip.x, y: tip.y }
          prevHeading = h
        }
        m.headingSamples = samples
        m.headingStart = samples[0]
        m.headingEnd = samples[samples.length - 1]
        m.contourSolved = solvedAny
        if (lastTip) prevTip = lastTip
      } else if (m.arc && m.contact) {
        // Engaged corner swivel arc: the G2/G3 centre is the contour corner,
        // so the tip stays pinned at the centre while the blade turns.
        prevHeading = m.headingEnd
        prevTip = { x: m.arc.cx, y: m.arc.cy }
      } else {
        // Z moves, rapids and lifted arcs keep the heading frozen at the last
        // solved cutting heading. The initial parser may have stored the
        // G-code travel direction for that heading, which is not the solved
        // blade angle at large knife offsets; overwrite it so the tip stays
        // pinned at the corner during the retract/lift instead of jumping.
        m.headingStart = prevHeading
        m.headingEnd = prevHeading
        m.headingSamples = null
        prevTip = { x: m.end.x - L * Math.cos(prevHeading), y: m.end.y - L * Math.sin(prevHeading) }
      }
    }
  }

  // ---------------------------------------------------------------------
  // G-code parser and simulation model
  // ---------------------------------------------------------------------

  function parseGcode (gcode, st, referencePolylines, materialW, materialH, solverPolylines) {
    const lines = gcode.split(/\r?\n/)
    const out = []
    let x = 0
    let y = 0
    let z = 0
    let motion = 0
    let feed = 0
    let lastHeading = 0
    let time = 0
    const cutDepth = Number(st.cut_depth) || 0
    const materialTop = Number(st.material_thickness) || 0.5
    const baseFeed = Number(st.feed_rate) || 2540
    const zFeed = Number(st.feed_rate_z) || 762
    const rapidFeed = Math.max(baseFeed * 2.5, 5000)
    const jogLift = Number(st.mov_depth) || 10
    let airSwivelCount = 0

    // The blade only changes orientation while its tip is pressed into the
    // material (a free-swivelling trailing knife has no actuator in the air).
    function engagedZ (z) {
      return z < materialTop - CONTACT_PENETRATION
    }

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      let raw = lines[lineIndex]
      if (!raw) continue
      raw = raw.replace(/\([^)]*\)/g, '')
      raw = raw.replace(/^\s*N\d+/i, '')
      raw = raw.trim()
      if (!raw || raw === '%') continue

      const words = []
      const re = /([A-Za-z])\s*([-+]?(?:\d+\.?\d*|\.\d+))/g
      let match
      while ((match = re.exec(raw)) !== null) {
        words.push({ letter: match[1].toUpperCase(), value: parseFloat(match[2]) })
      }
      if (!words.length) continue

      let hasX = false
      let hasY = false
      let hasZ = false
      let tx = x
      let ty = y
      let tz = z
      let iOff = 0
      let jOff = 0

      for (let w = 0; w < words.length; w++) {
        const word = words[w]
        if (word.letter === 'G') {
          const g = word.value
          if (g === 0 || g === 1 || g === 2 || g === 3) {
            motion = g
          }
        } else if (word.letter === 'F') {
          if (word.value > 0) feed = word.value
        } else if (word.letter === 'X') {
          tx = word.value
          hasX = true
        } else if (word.letter === 'Y') {
          ty = word.value
          hasY = true
        } else if (word.letter === 'Z') {
          tz = word.value
          hasZ = true
        } else if (word.letter === 'I') {
          iOff = word.value
        } else if (word.letter === 'J') {
          jOff = word.value
        }
      }

      if (!hasX && !hasY && !hasZ) continue
      if (hasZ && !hasX && !hasY && motion !== 0 && motion !== 1) continue
      if (motion === 2 || motion === 3) {
        if (!(hasX || hasY)) continue
      }

      const start = { x: x, y: y, z: z }
      const end = { x: tx, y: ty, z: tz }
      const dx = end.x - start.x
      const dy = end.y - start.y
      const dz = end.z - start.z
      const horiz = Math.sqrt(dx * dx + dy * dy)

      if (horiz < 1e-9 && Math.abs(dz) < 1e-9) {
        x = tx; y = ty; z = tz
        continue
      }

      let type = 'rapid'
      let arc = null
      let points = null
      let length = Math.sqrt(dx * dx + dy * dy + dz * dz)
      let moveFeed = feed

      if (motion === 0) {
        type = 'rapid'
        moveFeed = rapidFeed
      } else if (motion === 1) {
        if (horiz < 1e-9) {
          type = 'z'
          moveFeed = feed > 0 ? feed : zFeed
        } else if (end.z > cutDepth + 0.05) {
          type = 'turn'
          moveFeed = feed > 0 ? feed : baseFeed
        } else {
          type = 'cut'
          moveFeed = feed > 0 ? feed : baseFeed
        }
      } else {
        // G2 (clockwise) / G3 (counter-clockwise) arc
        const cx = start.x + iOff
        const cy = start.y + jOff
        const r0 = Math.hypot(start.x - cx, start.y - cy)
        const r1 = Math.hypot(end.x - cx, end.y - cy)
        const r = (r0 + r1) / 2
        if (r > 1e-6) {
          const a0 = Math.atan2(start.y - cy, start.x - cx)
          const a1 = Math.atan2(end.y - cy, end.x - cx)
          const cw = motion === 2
          let sweep = a1 - a0
          if (cw) {
            while (sweep >= -1e-9) sweep -= Math.PI * 2
          } else {
            while (sweep <= 1e-9) sweep += Math.PI * 2
          }
          if (Math.abs(sweep) < 1e-7) {
            sweep = cw ? -Math.PI * 2 : Math.PI * 2
          }
          arc = { cx: cx, cy: cy, r: r, a0: a0, sweep: sweep, cw: cw }
          const steps = Math.max(8, Math.min(72, Math.ceil(Math.abs(sweep) / (Math.PI / 32))))
          points = []
          for (let s = 0; s <= steps; s++) {
            const f = s / steps
            if (s === steps) {
              points.push({ x: end.x, y: end.y, z: end.z })
            } else {
              const ang = a0 + sweep * f
              points.push({
                x: cx + r * Math.cos(ang),
                y: cy + r * Math.sin(ang),
                z: start.z + dz * f
              })
            }
          }
          length = r * Math.abs(sweep)
          if (end.z > cutDepth + 0.05) type = 'turn'
          else type = 'arcCut'
        } else {
          type = 'cut'
        }
        moveFeed = feed > 0 ? feed : baseFeed
      }

      if (moveFeed <= 0) moveFeed = baseFeed
      let duration = (length / moveFeed) * 60
      if (!Number.isFinite(duration) || duration <= 0) duration = 0

      // Physical trailing-blade model:
      //  - While the tip is in the material it is dragged along; the blade
      //    aligns with the direction of travel. A G2/G3 swivel arc is centred
      //    on the contour corner, so the tip stays pinned at the centre while
      //    the head orbits it and the blade turns radially around it.
      //  - In the air (above the material top) there is nothing to push
      //    against: the free-swivelling blade keeps its last heading while
      //    the head translates or arcs, so it never rotates in mid-air.
      const hasXY = horiz > 1e-9
      let contact = false
      if (hasXY) {
        contact = engagedZ(start.z) && engagedZ(end.z)
      } else {
        // Vertical moves keep the trail continuous while the tip is (or was)
        // in the material, but do not rotate the blade.
        contact = engagedZ(start.z) || engagedZ(end.z)
      }

      let headingStart = lastHeading
      let headingEnd = lastHeading
      if (arc) {
        if (contact) {
          headingStart = arc.a0
          headingEnd = arc.a0 + arc.sweep
          lastHeading = headingEnd
        } else if (type === 'turn') {
          airSwivelCount++
        }
      } else if (hasXY && contact) {
        const h = Math.atan2(dy, dx)
        headingStart = h
        headingEnd = h
        lastHeading = h
      }

      const move = {
        type: type,
        motion: motion,
        start: start,
        end: end,
        arc: arc,
        points: points,
        headingStart: headingStart,
        headingEnd: headingEnd,
        contact: contact,
        startTime: time,
        duration: duration,
        endTime: time + duration
      }
      time += duration
      out.push(move)
      x = tx; y = ty; z = tz
    }

    // Search the cutter contour for the blade orientation that puts the tip
    // on the cut line while the tip is engaged in the material (see
    // applyContourSolver). Air moves keep their frozen heading.
    if (solverPolylines && solverPolylines.length) {
      applyContourSolver(out, st, solverPolylines, materialW, materialH, true)
    } else {
      applyContourSolver(out, st, referencePolylines || [], materialW, materialH, false)
    }

    // Build trail segments from cutting moves using trailing-blade kinematics:
    // tip = pivot - L * headingDirection.
    const L = Math.max(Number(st.knife_size) || 0.35, 0)
    trailData = []
    trailEndTimes = []
    trailCount = 0
    const MAX_TRAIL_SEGMENTS = 180000
    let lastTip = null

    for (let mi = 0; mi < out.length; mi++) {
      const m = out[mi]
      const cutting = (m.type === 'cut' || m.type === 'arcCut') && m.duration > 0 && m.contact
      if (!cutting) {
        // Keep the trail continuous through vertical moves and corner swivel
        // arcs while the blade is engaged. Break it whenever the tip leaves
        // the material or the head rapid-travels in the air.
        if (m.type === 'rapid' || m.motion === 0 || !m.contact) lastTip = null
        continue
      }
      const hLen = Math.hypot(m.end.x - m.start.x, m.end.y - m.start.y)
      let steps = 1
      if (m.arc) {
        steps = Math.max(4, Math.min(180, Math.ceil((Math.abs(m.arc.sweep) * m.arc.r) / 0.5)))
      } else {
        steps = Math.max(1, Math.min(240, Math.ceil(hLen / 0.5)))
      }
      for (let s = 1; s <= steps; s++) {
        if (trailCount >= MAX_TRAIL_SEGMENTS) break
        const f = s / steps
        const pos = positionAtProgress(m, f)
        const heading = headingAtProgress(m, f)
        const tip = {
          x: pos.x - L * Math.cos(heading),
          y: pos.y - L * Math.sin(heading),
          z: pos.z
        }
        if (lastTip) {
          trailData.push(
            lastTip.x, lastTip.z, -lastTip.y,
            tip.x, tip.z, -tip.y
          )
          trailEndTimes.push(m.startTime + m.duration * f)
          trailCount++
        }
        lastTip = tip
      }
      if (trailCount >= MAX_TRAIL_SEGMENTS) break
    }

    return { moves: out, totalDuration: time, airSwivelCount: airSwivelCount }
  }

  function positionAtProgress (m, f) {
    if (m.arc) {
      if (f >= 1) return { x: m.end.x, y: m.end.y, z: m.end.z }
      const ang = m.arc.a0 + m.arc.sweep * f
      return {
        x: m.arc.cx + m.arc.r * Math.cos(ang),
        y: m.arc.cy + m.arc.r * Math.sin(ang),
        z: m.start.z + (m.end.z - m.start.z) * f
      }
    }
    return {
      x: m.start.x + (m.end.x - m.start.x) * f,
      y: m.start.y + (m.end.y - m.start.y) * f,
      z: m.start.z + (m.end.z - m.start.z) * f
    }
  }

  function headingAtProgress (m, f) {
    if (m.headingSamples && m.headingSamples.length > 1) {
      const g = Math.max(0, Math.min(1, f)) * (m.headingSamples.length - 1)
      const i = Math.floor(g)
      const t = g - i
      const a = m.headingSamples[i]
      const b = m.headingSamples[Math.min(i + 1, m.headingSamples.length - 1)]
      let d = b - a
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      return a + d * t
    }
    return m.headingStart + (m.headingEnd - m.headingStart) * f
  }

  function findMoveAtTime (t) {
    if (!moves.length) return null
    if (t <= 0) return { move: moves[0], f: 0 }
    if (t >= totalDuration) return { move: moves[moves.length - 1], f: 1 }
    let lo = 0
    let hi = moves.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (moves[mid].endTime < t) lo = mid + 1
      else hi = mid
    }
    const m = moves[lo]
    let f = m.duration > 0 ? (t - m.startTime) / m.duration : 1
    f = Math.max(0, Math.min(1, f))
    return { move: m, f: f }
  }

  function updateSimulation () {
    if (!initialized) return

    const L = Math.max(Number(settings.knife_size) || 0.35, 0)
    let pos = { x: 0, y: 0, z: 0 }
    let heading = 0
    let type = '—'

    const found = findMoveAtTime(currentTime)
    if (found) {
      const m = found.move
      pos = positionAtProgress(m, found.f)
      heading = headingAtProgress(m, found.f)
      type = m.type
    }

    const tip = {
      x: pos.x - L * Math.cos(heading),
      y: pos.y - L * Math.sin(heading),
      z: pos.z
    }

    // Machine Z is referred to the bottom of the material (Z=0); the material
    // top is at Z=material_thickness. The knife group's origin local y=0 is
    // the blade tip, so the tip tracks the real cut depth in the sheet.
    const worldY = machineZToWorldY(pos.z)
    if (knifeGroup) {
      knifeGroup.position.set(pos.x, worldY, -pos.y)
      knifeGroup.rotation.y = heading
      knifeGroup.visible = true
    }
    if (pivotRing) {
      // Guide ring on the material top surface marking the programmed XY.
      pivotRing.position.set(pos.x, 0.08, -pos.y)
      pivotRing.visible = true
    }
    if (pivotDropLine) {
      // Start at the swivel hub / cutter-centre height and drop down to the
      // material plane, so the vertical guide is clearly visible even when
      // the blade tip is only a fraction of a millimetre below the surface.
      const planeY = 0.02
      const bladeLen = Math.max(Number(settings.blade_length) || 24, 4)
      const pivotCentreY = worldY + bladeLen * 0.2
      const dropLen = pivotCentreY - planeY
      if (dropLen > 1e-3) {
        pivotDropLine.visible = true
        pivotDropLine.position.set(pos.x, (pivotCentreY + planeY) / 2, -pos.y)
        pivotDropLine.scale.set(1, dropLen, 1)
      } else {
        pivotDropLine.visible = false
      }
    }
    if (tipSurfaceMarker) {
      // X-ray marker of the real blade tip XY on the top surface.
      tipSurfaceMarker.position.set(tip.x, 0.2, -tip.y)
      tipSurfaceMarker.visible = true
    }

    if (followKnife && camera) {
      const bladeLen = Math.max(Number(settings.blade_length) || 24, 4)
      cameraState.target.set(pos.x, worldY + bladeLen * 0.36, -pos.y)
      applyCamera()
    }

    if (trailGeometry && trailEndTimes.length) {
      // Upper bound: number of trail segments whose endTime <= currentTime.
      let lo = 0
      let hi = trailEndTimes.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (trailEndTimes[mid] <= currentTime + 1e-9) lo = mid + 1
        else hi = mid
      }
      const visible = currentTime >= totalDuration && totalDuration > 0
        ? trailEndTimes.length
        : lo
      trailGeometry.setDrawRange(0, visible * 6)
    }

    currentSnapshot = {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      worldY: worldY,
      tipX: tip.x,
      tipY: tip.y,
      tipZ: tip.z,
      heading: heading * 180 / Math.PI,
      type: type,
      contact: found ? !!found.move.contact : false
    }

    if (dom.hudMode) dom.hudMode.textContent = typeLabel(type, found ? found.move : null)
    if (dom.hudPos) dom.hudPos.textContent = pos.x.toFixed(2) + ' / ' + pos.y.toFixed(2) + ' / ' + pos.z.toFixed(2)
    if (dom.hudTip) dom.hudTip.textContent = tip.x.toFixed(2) + ' / ' + tip.y.toFixed(2) + ' / ' + tip.z.toFixed(2)
    if (dom.hudHeading) dom.hudHeading.textContent = (((heading * 180 / Math.PI) % 360 + 540) % 360 - 180).toFixed(1) + '°'

    if (dom.slider) {
      const sliderValue = totalDuration > 0 ? (currentTime / totalDuration) * 1000 : 0
      dom.slider.value = String(Math.round(sliderValue * 100) / 100)
    }
    if (dom.time) dom.time.textContent = formatTime(currentTime) + ' / ' + formatTime(totalDuration)
  }

  function typeLabel (type, move) {
    switch (type) {
      case 'rapid': return 'Rapid (lifted)'
      case 'cut': return move && !move.contact ? 'Cutting (no contact)' : 'Cutting'
      case 'arcCut': return move && !move.contact ? 'Arc cut (no contact)' : 'Arc cut'
      case 'turn': return move && !move.contact ? 'Swivel (lifted - no contact)' : 'Swivel / turn'
      case 'z': return 'Z move'
      default: return '—'
    }
  }

  function formatTime (seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
    const total = Math.round(seconds)
    const m = Math.floor(total / 60)
    const s = total % 60
    return m + ':' + String(s).padStart(2, '0')
  }

  function updatePlayButton () {
    if (!dom.play) return
    dom.play.textContent = playing ? '❚❚ Pause' : '▶ Play'
    dom.play.disabled = totalDuration <= 0
  }

  function play () {
    if (!initialized || totalDuration <= 0) return
    if (currentTime >= totalDuration) currentTime = 0
    playing = true
    updatePlayButton()
    ensureLoop()
  }

  function pause () {
    playing = false
    updatePlayButton()
    updateSimulation()
    if (!active) render()
  }

  function getState () {
    return {
      initialized: initialized,
      active: active,
      playing: playing,
      currentTime: currentTime,
      totalDuration: totalDuration,
      moveCount: moves.length,
      trailSegments: trailEndTimes.length,
      pathCounts: {
        cut: pathCounts.cut,
        swivel: pathCounts.swivel,
        rapid: pathCounts.rapid,
        z: pathCounts.z
      },
      followKnife: followKnife,
      materialW: materialW,
      materialH: materialH,
      materialThickness: materialThickness,
      airSwivelCount: airSwivelCount,
      warnings: simWarnings.slice(),
      current: currentSnapshot
    }
  }

  global.CutSimulator3D = {
    init: init,
    setActive: setActive,
    resize: resize,
    setModel: setModel,
    play: play,
    pause: pause,
    fitCamera: fitCamera,
    getState: getState
  }
})(window)
