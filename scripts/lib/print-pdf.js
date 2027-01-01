'use strict'

const { app, BrowserWindow } = require('electron')
const fs = require('fs')

const args = process.argv.slice(-2)
const htmlPath = args[0]
const pdfPath = args[1]

function sleep (ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms) })
}

app.whenReady().then(async function () {
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      sandbox: true,
      contextIsolation: true
    }
  })
  await win.loadFile(htmlPath)
  await sleep(800)
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: { top: 0.45, bottom: 0.45, left: 0.4, right: 0.4 }
  })
  fs.writeFileSync(pdfPath, pdf)
  win.destroy()
  app.quit()
}).catch(function (err) {
  console.error(err)
  app.exit(1)
})
