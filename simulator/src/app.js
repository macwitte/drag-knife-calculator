'use strict'

const electron = require('electron')
const app = electron.app
const Menu = electron.Menu
const dialog = electron.dialog
const ipcMain = electron.ipcMain
const shell = electron.shell
const config = require('./../package.json')
const path = require('path')
const THREE = require('three')
const { BrowserWindow } = require('electron')
const {remote} = require('electron')
const fs = require('fs');
const os = require('os');

let mainWindow;



app.on('ready', () => {

  mainWindow = new BrowserWindow({
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    }
  });  
  mainWindow.loadURL(path.join('file://', __dirname, '/main/index.html'));
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
});

ipcMain.handle('readUserDataPath', async (event, fileName) => {
  return (electron.app || electron.remote.app).getPath('userData');
});

ipcMain.on('exportSVG', function(event, data){
  let svgData = data.svgData;
  let svgExportPath = data.svgExportPath;
  let options = {
    title: "Export SVG file",
    defaultPath : svgExportPath,
    buttonLabel : "Save SVG file",
    filters :[
     {name: 'Scalable Vector Graphics', extensions: ['svg']},
     {name: 'All Files', extensions: ['*']}
    ]
   }
   
   let dialogResult = dialog.showSaveDialog(mainWindow, options);
   dialogResult.then(function(data){
      if(!data.canceled){
        try { 
          fs.writeFileSync(data.filePath, svgData, 'utf-8'); 
          mainWindow.webContents.send('updateSvgExportPath', data.filePath);        
        }
        catch(e) { console.log('Failed to save the file !' + e); }
      }
    })
});

ipcMain.on('exportPNG', function(event, data){
  let pngData = data.pngData;
  let pngExportPath = data.pngExportPath;
  let options = {
    title: "Export PNG file",
    defaultPath : pngExportPath,
    buttonLabel : "Save PNG file",
    filters :[
     {name: 'Portable Network Graphic', extensions: ['png']},
     {name: 'All Files', extensions: ['*']}
    ]
   }
   
   let dialogResult = dialog.showSaveDialog(mainWindow, options);
   dialogResult.then(function(data){
      if(!data.canceled){
        try { 
          fs.writeFileSync(data.filePath, pngData, 'utf-8'); 
          mainWindow.webContents.send('updatePngExportPath', data.filePath);        
        }
        catch(e) { console.log('Failed to save the file !' + e); }
      }
    })
});

ipcMain.on('exportGLB', function(event, data){
  let gltfData = data.gltfData;
  let glbExportPath = data.glbExportPath;
  let options = {
    title: "Export GLB file",
    defaultPath : glbExportPath,
    buttonLabel : "Save GLB file",
    filters :[
     {name: 'GLTF Binary', extensions: ['glb']},
     {name: 'All Files', extensions: ['*']}
    ]
   }
   
   let dialogResult = dialog.showSaveDialog(mainWindow, options);
   dialogResult.then(function(data){
      if(!data.canceled){
        
        try { 
          fs.writeFileSync(data.filePath, gltfData, 'utf-8'); 
          mainWindow.webContents.send('updateGlbExportPath', data.filePath);        
        }
        catch(e) { console.log('Failed to save the file !' + e); }
      }
    })


});

ipcMain.on('saveModel', function(event, objectDataModel){
  let options = {
    title: "Save Model file",
    defaultPath : app.getPath('documents') + '/model.json',
    buttonLabel : "Save Model file",
    filters :[
     {name: 'Models', extensions: ['json']},
     {name: 'All Files', extensions: ['*']}
    ]
   }
   
   let dialogResult = dialog.showSaveDialog(mainWindow, options);
   dialogResult.then(function(data){
      if(!data.canceled){
        let jsonStr = JSON.stringify(objectDataModel);
        try { fs.writeFileSync(data.filePath, jsonStr, 'utf-8'); }
        catch(e) { console.log('Failed to save the file !' + e); }
      }
    })
});


ipcMain.on('loadModel', function(event, data){
  let options = {
    title: "Load Model file",
    defaultPath : app.getPath('documents') + '/model.json',
    buttonLabel : "Load Model file",
    filters :[
     {name: 'Models', extensions: ['json']},
     {name: 'All Files', extensions: ['*']}
    ],
    properties:[
      "multiSelections",
      "openFile"
    ]
   }
   
   let dialogResult = dialog.showOpenDialog(mainWindow, options);
   dialogResult.then(function(data){
      if(!data.canceled){     
            mainWindow.webContents.send('loadModel', data.filePaths[0]);
      }
    })
});

ipcMain.handle('openLoadFileDialog', async (event, data) => {
  
  let title = data.title || "Load file";
  let filename  = data.filename  || "";
  let defaultPath = data.defaultPath || app.getPath('documents') + "/"+filename;
  let buttonLabel = data.buttonLabel || "Load";
  let extension = data.extension  || "dat";
  let filetype   = data.filetype  || "Data";

  let options = {
    title: title,
    defaultPath : defaultPath,
    buttonLabel : buttonLabel,
    filters :[
     {name: filetype, extensions: [extension]},
     {name: 'All Files', extensions: ['*']}
    ],
    properties:[
      "multiSelections",
      "openFile"
    ]
  }
  return dialog.showOpenDialog(mainWindow, options);
});


// Menu template and shortcuts
const template = [{
  label: 'Menu',
  submenu: [
    { label: 'About Lamp Designer', selector: 'orderFrontStandardAboutPanel:' },
    { type: 'separator' },
    { label: 'Save model', accelerator: 'CmdOrCtrl+S', click: function () { 
      mainWindow.webContents.send('saveModel', null);
    } },
    { label: 'Reload model', accelerator: 'CmdOrCtrl+Z', click: function () { 
      mainWindow.webContents.send('reloadModel', null);
    } },
    { label: 'Reset model to defaults', accelerator: 'CmdOrCtrl+R', click: function () { 
      mainWindow.webContents.send('resetModel', null);
    } },
    { label: 'Delete model', click: function () { 
      mainWindow.webContents.send('deleteModel', null);
    } },
    { label: 'Duplicate model', accelerator: 'CmdOrCtrl+D', click: function () { 
      mainWindow.webContents.send('duplicateModel', null);
    } },
    { type: 'separator' },
    { label: 'Export model data to file', accelerator: 'CmdOrCtrl+E', click: function () { 
      mainWindow.webContents.send('exportModel', null);
    } },
    { label: 'Import model data from file', accelerator: 'CmdOrCtrl+I', click: function () { 
      mainWindow.webContents.send('importModel', null);
    } },
    { type: 'separator' },
    { label: 'Export 2D model as SVG', accelerator: 'CmdOrCtrl+V', click: function () { 
      mainWindow.webContents.send('exportSVG', null);
    } },
    { label: 'Export 3D model as PNG', accelerator: 'CmdOrCtrl+P', click: function () { 
      mainWindow.webContents.send('exportPNG', null);
    } },
    { label: 'Export 3D model as GLB', accelerator: 'CmdOrCtrl+G', click: function () { 
      mainWindow.webContents.send('exportGLB', null);
    } },
    { label: 'Quit', accelerator: 'Command+Q', click: function () { app.quit() } }
  ]},
  {
    label: 'Edit',
    submenu: [
      {
        label: 'Reload',
        accelerator: 'CmdOrCtrl+R',
        click (item, focusedWindow) {
          if (focusedWindow) focusedWindow.reload()
        }
      },
      {
        label: 'Toggle Developer Tools',
        accelerator: process.platform === 'darwin' ? 'Alt+Command+I' : 'Ctrl+Shift+I',
        click (item, focusedWindow) {
          if (focusedWindow) focusedWindow.webContents.toggleDevTools()
        }
      }
    ]}
]


