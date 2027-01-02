#!/usr/bin/env node
'use strict'

const fs = require('fs')
const path = require('path')
const { spawnSync } = require('child_process')
const { ROOT_DIR, getRuntimeInfo } = require('./lib/runtime-info')
const { generateSbom } = require('./generate-sbom')
const { generateLicenseInfo } = require('./generate-license-info')
const { generateDocumentationPdf } = require('./generate-documentation')

function run (command, args, options) {
  const result = spawnSync(command, args, Object.assign({
    cwd: ROOT_DIR,
    stdio: 'inherit'
  }, options || {}))
  if (result.error || result.status !== 0) {
    throw new Error(command + ' ' + args.join(' ') + ' failed')
  }
}

function checkSyntax (rootDir) {
  const files = [
    'src/main/main.js',
    'src/main/preload.js',
    'src/renderer/js/app.js',
    'src/renderer/js/converter.js',
    'src/renderer/js/simulator-3d.js'
  ]
  files.forEach(function (file) {
    const full = path.join(rootDir, file)
    const result = spawnSync(process.execPath, ['--check', full], { stdio: 'inherit' })
    if (result.error || result.status !== 0) {
      throw new Error('Syntax check failed: ' + file)
    }
  })
  return files.length
}

function release () {
  const args = process.argv.slice(2)
  const skipBuild = args.indexOf('--skip-build') >= 0
  const skipDocs = args.indexOf('--skip-docs') >= 0
  const info = getRuntimeInfo(ROOT_DIR)
  const version = info.pkg.version

  if (info.lock.version !== version) {
    throw new Error('package-lock.json version (' + info.lock.version +
      ') does not match package.json version (' + version + ')')
  }
  if (info.lock.packages && info.lock.packages[''] &&
      info.lock.packages[''].version !== version) {
    throw new Error('package-lock root package version (' +
      info.lock.packages[''].version + ') does not match package.json version (' + version + ')')
  }

  console.log('Preparing Drag Knife Calculator v' + version)
  const checked = checkSyntax(ROOT_DIR)
  console.log('Syntax checks passed (' + checked + ' files)')

  const sbom = generateSbom(ROOT_DIR)
  console.log('Generated', path.relative(ROOT_DIR, sbom.path),
    '(' + sbom.components + ' components, ' + sbom.dependencies + ' dependency entries)')

  const license = generateLicenseInfo(ROOT_DIR)
  console.log('Generated', path.relative(ROOT_DIR, license.path),
    '(' + license.packages + ' locked packages, ' + license.licenseKinds + ' license kinds)')

  if (!skipDocs) {
    const pdf = generateDocumentationPdf(ROOT_DIR)
    if (pdf) console.log('Generated', path.relative(ROOT_DIR, pdf))
  } else {
    console.log('Skipping documentation PDF (--skip-docs)')
  }

  if (!skipBuild) {
    console.log('Building Windows installer...')
    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    run(npmCommand, ['run', 'dist:win', '--', '--publish', 'never'], {
      shell: process.platform === 'win32'
    })
    const artifacts = [
      'dist/Drag-Knife-Calculator-Setup-' + version + '.exe',
      'dist/Drag-Knife-Calculator-Setup-' + version + '.exe.blockmap',
      'dist/latest.yml'
    ]
    artifacts.forEach(function (artifact) {
      const full = path.join(ROOT_DIR, artifact)
      if (!fs.existsSync(full)) throw new Error('Expected build artifact missing: ' + artifact)
    })
    console.log('Build artifacts verified:')
    artifacts.forEach(function (artifact) { console.log('  ' + artifact) })
  } else {
    console.log('Skipping installer build (--skip-build)')
  }

  console.log('Release preparation complete for v' + version + '.')
  console.log('Next: review changes, commit, tag v' + version + ', push, and attach artifacts to the GitHub release.')
}

if (require.main === module) {
  try {
    release()
  } catch (err) {
    console.error('Release failed:', err && err.message ? err.message : err)
    process.exitCode = 1
  }
}
