#!/usr/bin/env node
'use strict'

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { ROOT_DIR, getRuntimeInfo } = require('./lib/runtime-info')

function encodePurlName (name) {
  return encodeURIComponent(name).replace(/%2F/g, '/')
}

function npmRef (name, version) {
  return 'pkg:npm/' + encodePurlName(name) + '@' + encodeURIComponent(version)
}

function licenseExpression (entry) {
  const license = entry && entry.license
  if (typeof license === 'string' && license.trim()) return license.trim()
  if (license && typeof license === 'object' && license.type) return String(license.type)
  return 'UNKNOWN'
}

function integrityToHex (integrity) {
  if (typeof integrity !== 'string') return null
  const match = integrity.match(/^sha512-(.+)$/)
  if (!match) return null
  try {
    return Buffer.from(match[1], 'base64').toString('hex')
  } catch (err) {
    return null
  }
}

function packageNameFromPath (packagePath) {
  const marker = 'node_modules/'
  const idx = packagePath.lastIndexOf(marker)
  return idx >= 0 ? packagePath.slice(idx + marker.length) : packagePath
}

function parentPackagePath (packagePath) {
  const marker = '/node_modules/'
  const idx = packagePath.lastIndexOf(marker)
  if (idx >= 0) return packagePath.slice(0, idx)
  const rest = packagePath.slice('node_modules/'.length)
  if (rest.startsWith('@')) {
    const parts = rest.split('/')
    return parts.length > 2 ? 'node_modules/' + parts.slice(0, parts.length - 2).join('/') : ''
  }
  const parts = rest.split('/')
  return parts.length > 1 ? 'node_modules/' + parts.slice(0, parts.length - 1).join('/') : ''
}

function resolvePackage (packages, fromPath, depName) {
  let current = fromPath
  while (true) {
    const candidate = (current ? current + '/' : '') + 'node_modules/' + depName
    if (packages[candidate]) return candidate
    if (!current) return null
    current = parentPackagePath(current)
  }
}

function generateSbom (rootDir) {
  const info = getRuntimeInfo(rootDir || ROOT_DIR)
  const { pkg, lock, paperVersion, threeVersion, threeDisplayVersion, threeRevision, electronVersion, bundled } = info
  const packages = lock.packages || {}
  const now = new Date().toISOString()

  const unique = new Map()
  Object.keys(packages).forEach(function (packagePath) {
    if (!packagePath) return
    const entry = packages[packagePath]
    if (!entry || !entry.version) return
    const name = entry.name || packageNameFromPath(packagePath)
    const id = name + '@' + entry.version
    if (!unique.has(id)) {
      unique.set(id, { name: name, version: entry.version, packagePath: packagePath, entry: entry })
    }
  })

  const components = []
  const paperRef = npmRef('paper', paperVersion)
  const threeNpmVersion = threeVersion
  const threeRef = npmRef('three', threeNpmVersion)
  const electronRef = npmRef('electron', electronVersion)
  const rootRef = npmRef(pkg.name, pkg.version)

  components.push({
    type: 'library',
    'bom-ref': paperRef,
    name: 'Paper.js',
    version: paperVersion,
    description: 'Vector graphics scripting library used for SVG import, path processing and toolpath generation (bundled as src/renderer/vendor/paper-full.js).',
    licenses: [{ expression: 'MIT' }],
    purl: paperRef,
    properties: [
      { name: 'vendored:path', value: 'src/renderer/vendor/paper-full.js' },
      { name: 'runtime:required', value: 'true' }
    ]
  })

  components.push({
    type: 'library',
    'bom-ref': threeRef,
    name: 'Three.js',
    version: threeDisplayVersion,
    description: 'WebGL 3D library used by the cut simulator (bundled as src/renderer/vendor/three.min.js).',
    licenses: [{ expression: 'MIT' }],
    purl: threeRef,
    properties: [
      { name: 'vendored:path', value: 'src/renderer/vendor/three.min.js' },
      { name: 'license:file', value: 'src/renderer/vendor/THREE-LICENSE.txt' },
      { name: 'runtime:required', value: 'true' }
    ]
  })

  const electronUnique = unique.get('electron@' + electronVersion)
  components.push({
    type: 'framework',
    'bom-ref': electronRef,
    name: 'Electron',
    version: electronVersion,
    description: 'Desktop application runtime. Bundles Chromium ' + bundled.chrome +
      ', Node.js ' + bundled.node + ' and V8 ' + bundled.v8 +
      ' with their own third-party notices (LICENSES.chromium.html in the Electron distribution).',
    licenses: [{ expression: electronUnique ? licenseExpression(electronUnique.entry) : 'MIT' }],
    purl: electronRef,
    properties: [
      { name: 'runtime:required', value: 'true' },
      { name: 'bundled:chrome', value: bundled.chrome },
      { name: 'bundled:node', value: bundled.node },
      { name: 'bundled:v8', value: bundled.v8 },
      { name: 'third-party-notices', value: 'node_modules/electron/dist/LICENSES.chromium.html' }
    ]
  })

  const npmPackages = Array.from(unique.values())
    .filter(function (item) { return !(item.name === 'electron' && item.version === electronVersion) })
    .sort(function (a, b) {
      if (a.name !== b.name) return a.name < b.name ? -1 : 1
      if (a.version !== b.version) return a.version < b.version ? -1 : 1
      return a.packagePath < b.packagePath ? -1 : (a.packagePath > b.packagePath ? 1 : 0)
    })

  npmPackages.forEach(function (item) {
    const entry = item.entry
    const component = {
      type: 'library',
      'bom-ref': npmRef(item.name, item.version),
      name: item.name,
      version: item.version,
      licenses: [{ expression: licenseExpression(entry) }],
      purl: npmRef(item.name, item.version)
    }
    if (entry.dev || entry.optional) component.scope = 'optional'
    const props = [{ name: 'npm:path', value: item.packagePath }]
    if (entry.dev) props.push({ name: 'development', value: 'true' })
    component.properties = props
    if (entry.resolved && /^https?:\/\//i.test(entry.resolved)) {
      component.externalReferences = [{ type: 'distribution', url: entry.resolved }]
    }
    const hash = integrityToHex(entry.integrity)
    if (hash) component.hashes = [{ alg: 'SHA-512', content: hash }]
    components.push(component)
  })

  const dependencies = []
  const rootDeps = []
  const addRef = function (set, name, version) {
    set.add(npmRef(name, version))
  }

  const rootSet = new Set()
  rootSet.add(paperRef)
  rootSet.add(threeRef)
  rootSet.add(electronRef)
  const directNames = Object.keys(Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {}))
  directNames.forEach(function (name) {
    const p = 'node_modules/' + name
    if (packages[p] && packages[p].version) addRef(rootSet, name, packages[p].version)
  })
  rootDeps.push.apply(rootDeps, Array.from(rootSet))
  dependencies.push({
    ref: rootRef,
    dependsOn: rootDeps.sort()
  })

  const allNpmItems = Array.from(unique.values()).sort(function (a, b) {
    if (a.name !== b.name) return a.name < b.name ? -1 : 1
    if (a.version !== b.version) return a.version < b.version ? -1 : 1
    return 0
  })

  allNpmItems.forEach(function (item) {
    const entry = item.entry
    const depNames = Object.keys(Object.assign({}, entry.dependencies || {}, entry.optionalDependencies || {}))
    const refs = new Set()
    depNames.forEach(function (depName) {
      const resolvedPath = resolvePackage(packages, item.packagePath, depName)
      if (!resolvedPath) return
      const depEntry = packages[resolvedPath]
      if (!depEntry || !depEntry.version) return
      addRef(refs, depName, depEntry.version)
    })
    dependencies.push({
      ref: npmRef(item.name, item.version),
      dependsOn: Array.from(refs).sort()
    })
  })

  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: 'urn:uuid:' + crypto.randomUUID(),
    version: 1,
    metadata: {
      timestamp: now,
      tools: [
        {
          vendor: 'Drag Knife Calculator',
          name: 'sbom-generator',
          version: pkg.version
        }
      ],
      component: {
        type: 'application',
        'bom-ref': rootRef,
        name: pkg.name,
        version: pkg.version,
        description: pkg.description,
        licenses: [{ expression: pkg.license || 'MIT' }],
        purl: rootRef,
        properties: [
          { name: 'runtime:electron', value: electronVersion },
          { name: 'runtime:paper.js', value: paperVersion },
          { name: 'runtime:three.js', value: threeRevision !== 'unknown' ? 'r' + threeRevision + ' (' + threeVersion + ')' : threeVersion }
        ]
      }
    },
    components: components,
    dependencies: dependencies
  }

  const outPath = path.join(info.rootDir, 'docs', 'sbom.cdx.json')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(sbom, null, 2) + '\n', 'utf8')
  return {
    path: outPath,
    components: components.length,
    dependencies: dependencies.length
  }
}

if (require.main === module) {
  const result = generateSbom()
  console.log('Generated SBOM:', path.relative(ROOT_DIR, result.path),
    '(' + result.components + ' components, ' + result.dependencies + ' dependency entries)')
}

module.exports = { generateSbom }
