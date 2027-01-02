#!/usr/bin/env node
'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const { ROOT_DIR } = require('./lib/runtime-info')

function hasPandoc () {
  const probe = spawnSync('pandoc', ['--version'], { stdio: 'ignore' })
  return !probe.error && probe.status === 0
}

function generateDocumentationPdf (rootDir) {
  const dir = rootDir || ROOT_DIR
  if (!hasPandoc()) {
    console.warn('pandoc not found; skipping docs/DOCUMENTATION.pdf generation.')
    return null
  }
  const docsDir = path.join(dir, 'docs')
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dkg-docs-'))
  const htmlPath = path.join(tempDir, 'documentation.html')
  const pdfPath = path.join(docsDir, 'DOCUMENTATION.pdf')
  const cssPath = path.join(docsDir, 'documentation.css')

  const pandoc = spawnSync('pandoc', [
    'DOCUMENTATION.md',
    '-f', 'gfm',
    '-t', 'html5',
    '-s',
    '--metadata', 'pagetitle=Drag Knife Calculator Documentation',
    '--css', cssPath,
    '--resource-path', docsDir,
    '--embed-resources',
    '-o', htmlPath
  ], { cwd: docsDir, stdio: 'inherit' })
  if (pandoc.error || pandoc.status !== 0) {
    fs.rmSync(tempDir, { recursive: true, force: true })
    throw new Error('pandoc failed to render documentation HTML')
  }

  const electronPath = require('electron')
  const workerPath = path.join(__dirname, 'lib', 'print-pdf.js')
  const printed = spawnSync(electronPath, ['--headless', '--disable-gpu', workerPath, htmlPath, pdfPath], {
    cwd: dir,
    stdio: 'inherit'
  })
  fs.rmSync(tempDir, { recursive: true, force: true })
  if (printed.error || printed.status !== 0) {
    throw new Error('Electron failed to print documentation PDF')
  }
  return pdfPath
}

if (require.main === module) {
  const result = generateDocumentationPdf()
  if (result) console.log('Generated documentation PDF:', path.relative(ROOT_DIR, result))
}

module.exports = { generateDocumentationPdf }
