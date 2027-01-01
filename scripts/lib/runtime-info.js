'use strict'

const fs = require('fs')
const path = require('path')

const ROOT_DIR = path.resolve(__dirname, '..', '..')

const ELECTRON_RUNTIME = {
  '25.1.0': {
    chrome: '114.0.5735.106',
    node: '18.15.0',
    v8: '11.4.183.19-electron.0'
  }
}

function readJson (filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function getRuntimeInfo (rootDir) {
  const dir = rootDir || ROOT_DIR
  const pkg = readJson(path.join(dir, 'package.json'))
  const lock = readJson(path.join(dir, 'package-lock.json'))

  const paperSrc = fs.readFileSync(path.join(dir, 'src', 'renderer', 'vendor', 'paper-full.js'), 'utf8')
  const paperMatch = paperSrc.match(/Paper\.js v([0-9]+\.[0-9]+\.[0-9]+)/)
  const paperVersion = paperMatch ? paperMatch[1] : 'unknown'

  const threeSrc = fs.readFileSync(path.join(dir, 'src', 'renderer', 'vendor', 'three.min.js'), 'utf8')
  const threeMatch = threeSrc.match(/const e="(\d+)",n=0,i=1/)
  const threeRevision = threeMatch ? threeMatch[1] : 'unknown'
  const threeVersion = threeRevision !== 'unknown' ? '0.' + threeRevision + '.0' : 'unknown'
  const threeDisplayVersion = threeRevision !== 'unknown'
    ? threeVersion + ' (r' + threeRevision + ')'
    : 'unknown'

  const electronEntry = lock.packages && lock.packages['node_modules/electron']
  const electronVersion = (electronEntry && electronEntry.version) ||
    (pkg.devDependencies && pkg.devDependencies.electron) || 'unknown'
  const bundled = ELECTRON_RUNTIME[electronVersion] || {
    chrome: 'bundled with Electron ' + electronVersion,
    node: 'bundled with Electron ' + electronVersion,
    v8: 'bundled with Electron ' + electronVersion
  }

  return {
    rootDir: dir,
    pkg,
    lock,
    paperVersion,
    threeVersion,
    threeRevision,
    threeDisplayVersion,
    electronVersion,
    bundled
  }
}

module.exports = {
  ROOT_DIR,
  getRuntimeInfo
}
