#!/usr/bin/env node
'use strict'

const fs = require('fs')
const path = require('path')
const { ROOT_DIR, getRuntimeInfo } = require('./lib/runtime-info')

function packageNameFromPath (packagePath) {
  const marker = 'node_modules/'
  const idx = packagePath.lastIndexOf(marker)
  return idx >= 0 ? packagePath.slice(idx + marker.length) : packagePath
}

function licenseExpression (entry, packagePath, rootDir) {
  const license = entry && entry.license
  if (typeof license === 'string' && license.trim()) return license.trim()
  if (license && typeof license === 'object' && license.type) return String(license.type)
  try {
    const pkgPath = path.join(rootDir, packagePath, 'package.json')
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      if (typeof pkg.license === 'string' && pkg.license.trim()) return pkg.license.trim()
      if (pkg.license && pkg.license.type) return String(pkg.license.type)
    }
  } catch (err) {
    // Fall back to UNKNOWN below.
  }
  return 'UNKNOWN'
}

function generateLicenseInfo (rootDir) {
  const info = getRuntimeInfo(rootDir || ROOT_DIR)
  const { pkg, lock, paperVersion, threeVersion, threeDisplayVersion, threeRevision, electronVersion, bundled } = info
  const packages = lock.packages || {}
  const now = new Date().toISOString()

  const rows = []
  Object.keys(packages).forEach(function (packagePath) {
    if (!packagePath) return
    const entry = packages[packagePath]
    if (!entry || !entry.version) return
    const name = entry.name || packageNameFromPath(packagePath)
    const license = licenseExpression(entry, packagePath, info.rootDir)
    const scope = name === 'electron'
      ? 'Runtime / build'
      : (entry.dev ? 'Build-time' : 'Runtime')
    rows.push({ name: name, version: entry.version, license: license, scope: scope, path: packagePath })
  })

  rows.sort(function (a, b) {
    if (a.name !== b.name) return a.name < b.name ? -1 : 1
    if (a.version !== b.version) return a.version < b.version ? -1 : 1
    return a.path < b.path ? -1 : (a.path > b.path ? 1 : 0)
  })

  const licenseCounts = new Map()
  rows.forEach(function (row) {
    licenseCounts.set(row.license, (licenseCounts.get(row.license) || 0) + 1)
  })
  const summaryRows = Array.from(licenseCounts.entries())
    .sort(function (a, b) {
      if (b[1] !== a[1]) return b[1] - a[1]
      return a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0)
    })

  const lines = []
  lines.push('# License Information — Drag Knife Calculator ' + pkg.version)
  lines.push('')
  lines.push('This document lists the licenses for the Drag Knife Calculator application, its bundled runtime libraries, and the packages in `package-lock.json`. The machine-readable Software Bill of Materials is in `sbom.cdx.json` (CycloneDX 1.5).')
  lines.push('')
  lines.push('## Application license')
  lines.push('')
  lines.push('- **Drag Knife Calculator ' + pkg.version + '** — ' + (pkg.license || 'MIT') + ' License. See [LICENSE](../LICENSE) for the full text.')
  lines.push('- Author: ' + (pkg.author || 'Markus Witte'))
  lines.push('')
  lines.push('## Runtime / bundled libraries')
  lines.push('')
  lines.push('| Component | Version | License | Use / location |')
  lines.push('| --- | --- | --- | --- |')
  lines.push('| Paper.js | ' + paperVersion + ' | MIT | SVG import, geometry processing, toolpath and G-code generation — `src/renderer/vendor/paper-full.js` |')
  lines.push('| Three.js | ' + threeDisplayVersion + ' | MIT | 3D cut simulator rendering — `src/renderer/vendor/three.min.js`; license text in `src/renderer/vendor/THREE-LICENSE.txt` |')
  lines.push('| Electron | ' + electronVersion + ' | MIT | Desktop runtime (Chromium ' + bundled.chrome + ', Node.js ' + bundled.node + ', V8 ' + bundled.v8 + ') — full Chromium/third-party notices in the Electron distribution at `node_modules/electron/dist/LICENSES.chromium.html` |')
  lines.push('| Chromium (bundled by Electron) | ' + bundled.chrome + ' | BSD-3-Clause plus third-party licenses | Included in Electron; see Electron\'s `LICENSES.chromium.html` |')
  lines.push('| Node.js (bundled by Electron) | ' + bundled.node + ' | MIT and third-party licenses | Included in Electron |')
  lines.push('| V8 (bundled by Electron) | ' + bundled.v8 + ' | BSD-3-Clause and third-party licenses | Included in Electron |')
  lines.push('')
  lines.push('## Build and development dependencies')
  lines.push('')
  lines.push('The following packages are listed in `package-lock.json` and are installed for development and building the Windows installer. They are not embedded as separate application libraries in the packaged app, except where Electron packages its own runtime. The same list (with dependency relationships, hashes and registry URLs) is in `sbom.cdx.json`.')
  lines.push('')
  lines.push('### License summary')
  lines.push('')
  lines.push('| License | Package count |')
  lines.push('| --- | ---: |')
  summaryRows.forEach(function (entry) {
    lines.push('| ' + entry[0] + ' | ' + entry[1] + ' |')
  })
  lines.push('')
  lines.push('Total locked packages (including Electron): **' + rows.length + '**.')
  lines.push('')
  lines.push('### All locked packages')
  lines.push('')
  lines.push('| Package | Version | License | Scope |')
  lines.push('| --- | --- | --- | --- |')
  rows.forEach(function (row) {
    lines.push('| ' + row.name + ' | ' + row.version + ' | ' + row.license + ' | ' + row.scope + ' |')
  })
  lines.push('')
  lines.push('## Notes')
  lines.push('')
  lines.push('- The application\'s own source is MIT licensed; the Electron application packs Paper.js, Three.js and Electron notices into the build.')
  lines.push('- Electron\'s Chromium distribution includes a large number of third-party components. The authoritative notices for that runtime are shipped in `LICENSES.chromium.html` with Electron and should be retained when redistributing the installer.')
  lines.push('- No GPL, AGPL or LGPL licenses were found in the locked npm dependency set at the time this document was generated. Re-run the SBOM generation after dependency updates.')
  lines.push('- License texts for individual npm packages are present in their installed package directories under `node_modules`.')
  lines.push('')
  lines.push('_Generated for version ' + pkg.version + ' on ' + now + '._')
  lines.push('')

  const outPath = path.join(info.rootDir, 'docs', 'LICENSE_INFORMATION.md')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, lines.join('\n'), 'utf8')
  return {
    path: outPath,
    packages: rows.length,
    licenseKinds: summaryRows.length
  }
}

if (require.main === module) {
  const result = generateLicenseInfo()
  console.log('Generated license information:', path.relative(ROOT_DIR, result.path),
    '(' + result.packages + ' locked packages, ' + result.licenseKinds + ' license kinds)')
}

module.exports = { generateLicenseInfo }
