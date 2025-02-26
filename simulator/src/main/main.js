const jQuery = require('jquery')
const ipcRenderer = require('electron').ipcRenderer
const THREE = require('three')

const svgPreview = require('../components/previewSVG')
const render3D   = require('../components/preview3D')
const render2D   = require('../components/preview2D')

const {DataModel}  = require('./../components/shared/model')

const {Utils}  = require('../components/shared/utils')
const paper = require('paper')
const fs = require('fs');
const {PaperOffset} = require('paperjs-offset');



let tabName;
let dataModel = new DataModel();
let objectDataModel;
let objectConfigModel;
let currentModelFile;
let currentModelEntryDiv;
let timeoutHandle = null;
let asarModelBaseDir = __dirname +"\\..\\..\\assets\\models\\instances";
let modelBaseDir = __dirname +"\\..\\..\\assets\\models\\instances"; 
let asarMode = false;
let userDataPath;//e.g. <userpath>\AppData\Roaming\LaserCutDesigner ->   in asar mode the modeBaseDir is changed to <userDataPath>\assets\models\instances

function generateTimestamp() { 
  let str = new Date().getTime().toString();
  return str.padStart(14,'0');
}

ipcRenderer.invoke('readUserDataPath').then(
  result => {
    userDataPath = result;
    asarMode = checkAsarMode();
    if(asarMode){
      let instancesFolder = userDataPath + "\\assets\\models\\instances";
      if (!fs.existsSync(instancesFolder)) {
        fs.mkdirSync(instancesFolder, {recursive: true});
      }
      //copy everything which does not already exist in user data folder
      let filenames = fs.readdirSync(modelBaseDir);
      filenames.forEach(filename => {
        let srcFile = modelBaseDir + "\\" + filename;
        if(srcFile.endsWith(".json")){
          try { 
            let dstFile = instancesFolder + "\\" + filename;
            if (!fs.existsSync(dstFile)) {
              fs.copyFileSync(srcFile, dstFile);
            }
          }
          catch(e) { console.log('Failed to check asar mode!' + e); }
        }
      });
      modelBaseDir = instancesFolder;
    }
  }
);

ipcRenderer.on('exportSVG', function(event, data){
  onExportSVG();
});

ipcRenderer.on('exportPNG', function(event, data){
  onExportPNG();
});

ipcRenderer.on('exportGLB', function(event, data){
  onExportGLB();
});

ipcRenderer.on('loadModel', function(event, data){
  onInternalLoadModel(data);
});

ipcRenderer.on('exportModel', function(event, data){
  onSaveModelAs();
});

ipcRenderer.on('importModel', function(event, data){
  onLoadModel();
});

ipcRenderer.on('reloadModel', function(event, data){
  onReloadModel();
});

ipcRenderer.on('resetModel', function(event, data){
  onResetModel();
});

ipcRenderer.on('deleteModel', function(event, data){
  onDeleteModel();
});

ipcRenderer.on('saveModel', function(event, data){
  onSaveModel();
});

ipcRenderer.on('duplicateModel', function(event, data){
  onDuplicateModel();
});

ipcRenderer.on('updateSvgExportPath', function(event, data){
  onUpdateSvgExportPath(data);
});

ipcRenderer.on('updatePngExportPath', function(event, data){
  onUpdatePngExportPath(data);
});

ipcRenderer.on('updateGlbExportPath', function(event, data){
  onUpdateGlbExportPath(data);
});

const checkAsarMode = function(){
  try { 
    let tokenWrite = generateTimestamp();
    let file = modelBaseDir+"\\asar.chk";
    fs.writeFileSync(file, tokenWrite, 'utf-8'); 
    let tokenRead= fs.readFileSync(file);
    let asarMode = (tokenWrite===tokenRead);
    if(!asarMode){
      fs.unlinkSync(file);
    }
    return asarMode;
  }
  catch(e) { 
    return true; //writeFileSync fails for asar package
  }
  return false;
}

const onUpdateSvgExportPath = function(data){
  objectDataModel.svgExportPath = data;
}

const onUpdatePngExportPath = function(data){
  objectDataModel.pngExportPath = data;
}

const onUpdateGlbExportPath = function(data){
  objectDataModel.glbExportPath = data;
}

const onExportSVG = function(){
  let svg = dataModel.getModel().exportSVG(1,"mm", true);
  let svgData = Utils.convertSVGToText(svg);
  ipcRenderer.send('exportSVG', {svgData:svgData,svgExportPath:objectDataModel.svgExportPath});
}

const onExportPNG = function(){
  let pngData = render3D.renderPreviewImage(1920,1080);
  //convert data url to raw file data
  let dataurl = pngData;
  var arr = dataurl.split(','), mime = arr[0].match(/:(.*?);/)[1],
      bstr = atob(arr[1]), n = bstr.length, u8arr = new Uint8Array(n);
  while(n--){
    u8arr[n] = bstr.charCodeAt(n);
  }
  //open save file dialog
  ipcRenderer.send('exportPNG', {pngData:u8arr,pngExportPath:objectDataModel.pngExportPath});
}

const onExportGLB = function(){
  render3D.exportGltf(function(gltfData){
    let strGltf = JSON.stringify(gltfData);
    ipcRenderer.send('exportGLB', {gltfData:strGltf,glbExportPath:objectDataModel.glbExportPath});
  });
}

const onSaveModel = function(){ 
  let imgDataUrl = render3D.renderPreviewImage();
  objectDataModel.previewImage = imgDataUrl;
  updateModelListEntry();
  cleanupUnknownModelValues(objectDataModel);
  updateElementPositionsFromDataModel(objectDataModel);
  let jsonStr = JSON.stringify(objectDataModel);
  try { fs.writeFileSync(currentModelFile, jsonStr, 'utf-8'); }
  catch(e) { console.log('Failed to save the file !' + e); }
}

const updateElementPositionsFromDataModel = function(objectDataModel){
  let elements = dataModel.getModel().viewModel.elements;
  objectDataModel.elementData = [];
  for(let idx=0; idx<elements.length; idx++){
    let element = elements[idx];
    let bounds = element.bounds;
    objectDataModel.elementData.push({
      w : Math.round(bounds.width),
      h : Math.round(bounds.height),
      x : Math.round(element.position2D.x),
      y : Math.round(element.position2D.y)
    });
  }
}

const updateElementPositionsToDataModel = function(objectDataModel){
  let elements = dataModel.getModel().viewModel.elements;
  let elementDatas = objectDataModel.elementData;
  if(elementDatas){
    if(elementDatas.length==elements.length){
      //make consistency check first, if sizes are exactly the same
      for(let idx=0; idx<elementDatas.length; idx++){
        let element = elements[idx];
        let elementData = elementDatas[idx];
        let bounds = element.bounds;
        if(Math.round(bounds.width) != Math.round(elementData.w) || Math.round(bounds.height) != Math.round(elementData.h)){
          return;
        }
      }

      //now update element position2D values
      for(let idx=0; idx<elementDatas.length; idx++){
        let element = elements[idx];
        let elementData = elementDatas[idx];
        element.position2D = new paper.Point(elementData.x, elementData.y);
      }
    }
  }
}

const onDuplicateModel  = function(){ 
  let imgDataUrl = render3D.renderPreviewImage();
  let tmpObjectDataModel = JSON.parse(JSON.stringify(objectDataModel));//create copy
  tmpObjectDataModel.previewImage = imgDataUrl;
  cleanupUnknownModelValues(tmpObjectDataModel);
  let jsonStr = JSON.stringify(tmpObjectDataModel);
  while(true){  //assure new file is created
    let ts = generateTimestamp();
    let path = modelBaseDir + "/" + "model-"+ts+".json";
    if(!fs.existsSync(path)){
      fs.writeFileSync(path, jsonStr);
      addModelEntry(path);  
      break;
    }
  } 
}

const onInternalLoadModel = function(data){
  while(true){  
    let ts = generateTimestamp();
    let path = modelBaseDir + "/" + "model-"+ts+".json";
    if(!fs.existsSync(path)){
      fs.copyFile(data, path, function(){
        addModelEntry(path);  
      });
      break;
    }
  } 
}

const onSaveModelAs = function(){ 
  let imgDataUrl = render3D.renderPreviewImage();
  objectDataModel.previewImage = imgDataUrl;
  cleanupUnknownModelValues(objectDataModel);
  ipcRenderer.send('saveModel', objectDataModel);
}

const setDefaultModelValues = function(){
  objectConfigModel.editorData.forEach(function(data, index){
    let modelData = getModelDataById(data.name);
    if(modelData === null || modelData === undefined){
      modelData = {
        "name" : data.name,
        "value" : data.def
      }
      objectDataModel.modelData.push(modelData);
    }
  });
}

const cleanupUnknownModelValues = function(objectDataModel_){
  let cleanedModelData = [];
  objectDataModel_.modelData.forEach(function(data, index){
    let modelData = getConfigDataById(data.name);
    if(modelData != null){
      cleanedModelData.push(data);
    }
  });
  objectDataModel_.modelData = cleanedModelData;
}


const onLoadModel = function(file){
  currentModelFile = file;
  if(file===null || file===undefined){
    ipcRenderer.send('loadModel');
  } else {
    objectDataModel = loadModelData(file);
    if(objectDataModel){
      let filename = Utils.getFilename(file);
      let globalConfig = {"lastModel": filename};
      saveGlobalConfig(globalConfig);
      objectConfigModel = loadModelConfig(objectDataModel.configName);
      setDefaultModelValues();
      updateProjectSettings();
      initModel();
    }
  }
  
}


const onResetModel = function(){
  objectDataModel.modelData = [];
  setDefaultModelValues();
  updateProjectSettings();
  updateModel();
  // setTimeout(function() { 
  //   onSaveModel();
  // }, 100);

}

const onDeleteModel = function(){
  file = currentModelFile;
  if(asarMode){
    let filename = Utils.getFilename(file);
    let f = asarModelBaseDir + "\\" + filename;
    if(fs.existsSync(f)){
      fs.writeFileSync(file, "");
    } else {
      fs.unlinkSync(file);
    }
  } else {
    fs.unlinkSync(file);
  }
  initModelList();
}

const onReloadModel = function(){
  file = currentModelFile;
  objectDataModel = loadModelData(file);
  if(objectDataModel){
    objectConfigModel = loadModelConfig(objectDataModel.configName);
    setDefaultModelValues();
    updateProjectSettings();
    updateModel();
  }
}

const minus = function(p2A,p2B){
  return new paper.Point(p2A.x - p2B.x, p2A.y - p2B.y);
}

const plus = function(p2A,p2B){
  return new paper.Point(p2A.x + p2B.x, p2A.y + p2B.y);
}

const onNestModel = function(){
 
  let viewModel = dataModel.getModel().viewModel;
  let elements = viewModel.elements;
  if(!elements || elements.length<=1){
    return;
  }

  //order by bounds area size from large to small
  let orderedElements = [];
  orderedElements.push(...elements);
  orderedElements.sort(function(a, b){
    return (b.bounds.area) - (a.bounds.area);
  });

  //reset all position2D values
  // svgPreview.updateRendering();
  for(let idx=0;idx<orderedElements.length;idx++){
    orderedElements[idx].position2D = new paper.Point(0,0);
  }
  // svgPreview.updateRendering(); //debug
  
  let layer = orderedElements[0].paperGroup;

  for(let idx=1;idx<orderedElements.length;idx++){
    let element = orderedElements[idx];    
    let path_ = element.paperGroup;

    let minSpace = 4;
    let path = PaperOffset.offset(unite1(path_), minSpace);
    let steps = 8;
    let e_pos = element.position2D;
    let p_pos = path.position;
    let delta = minus(p_pos, e_pos);

    let bounds = findClosestBounds(path, layer, steps, element);
    path.position = bounds.center;
    
    //debugView(element, layer, path, delta);//Debug

    path_.position = bounds.center;
    layer = unite2(layer, path_);

    element.position2D = path.bounds.center; 
    element.position2D.x -= delta.x;
    element.position2D.y -= delta.y;
  }

  svgPreview.updateRendering();
  render2D.updateRendering();
}

//searches for result of smallest bounding area;
const findClosestBounds  = function(e_path, l_path, steps, element){
  let outerPath = createNonIntersectingPath(e_path.bounds, l_path.bounds);
  
  let halfOffset = outerPath.length/2;
  let stepOffset = halfOffset/steps;
  let opt_bounds = null;
  let smallest_area = Number.MAX_VALUE;

  let e_pos = element.position2D;
  let p_pos = e_path.position;
  let delta = minus(p_pos, e_pos);

  for(let step = 0; step<steps; step++){

    let offsetA = step*stepOffset;
    let offsetB = halfOffset + offsetA;
    
    let pA = outerPath.getPointAt(offsetA);
    let pB = outerPath.getPointAt(offsetB);

    let sideFactor = 1.3;
    if(l_path.bounds.width>sideFactor*l_path.bounds.height){
      if(pA.y>l_path.bounds.top && pA.y<l_path.bounds.bottom){
        continue;
      }
    } else if(l_path.bounds.height>sideFactor*l_path.bounds.width) {
      if(pA.x>l_path.bounds.left && pA.y<l_path.bounds.right){
        continue;
      }
    } 

    let p_line = new paper.Path.Line(pA, pB);
    
    //now move element along path and check for intersection
    let bounds = findClosestBoundsAlongPath(p_line, e_path, l_path, 7, element);

    e_path.position = bounds.center;
    //debugView(element, l_path, e_path, delta );//Debug

    let area = l_path.bounds.unite(e_path.bounds).area;

    if(area<smallest_area){
      opt_bounds = e_path.bounds;
      smallest_area = area;

      e_path.position = opt_bounds.center;
      //debugView(element, l_path, e_path, delta );
    }
  }

  e_path.position = opt_bounds.center;
  //debugView(element, l_path, e_path, delta );

  return opt_bounds;
}

const debugView = function(element, l, p, delta){
  svgPreview.setGroup(l,p);
}

const calculateArea = function(paperItem){
  let result = 0;
  if(paperItem instanceof paper.Group){
    let children = paperItem.children;
    for(let idx = 0;idx<children.length;idx++){
      let child = children[idx];
      let area = calculateArea(child);
      result += area;
    }
  } else {
    result = paperItem.area;
  }
  return result;
}

const unite1 = function(paperItem_){
  let paperItem = paperItem_;
  let united = new paper.Path();
  if(paperItem instanceof paper.Group){
    let children = paperItem.children;
    for(let idx = 0;idx<children.length;idx++){
      let child = children[idx];
      united = united.unite(unite1(child));
    }
  } else {
    return paperItem;
  }
  return united;
}

const unite2 = function(paperItem1, paperItem2){
  let a = unite1(paperItem1);
  let b = unite1(paperItem2);
  return a.unite(b);
}

const findClosestBoundsAlongPath = function(path, e_path, l_path, steps, element){
  let maxOffset = path.length;
  let stepOffset = maxOffset/steps;
  let opt_bounds = null;;
  let smallest_area = Number.MAX_VALUE;

  let e_pos = element.position2D;
  let p_pos = e_path.position;
  let delta = minus(p_pos, e_pos);

  let areaAll = calculateArea(l_path) + calculateArea(e_path);

  for(let step = 0; step<=steps; step++){
    let offset = step*stepOffset;
    let p;
    if(step<steps){
      p = path.getPointAt(offset);
    } else {
      p = path.getPointAt(maxOffset);
    }    
    e_path.position = p;
    // debugView(element, l_path, e_path, delta );//Debug
   
    
    let areaUnited = unite2(l_path, e_path).area;
    if(Math.abs(areaAll-areaUnited)<0.001){
      let area = l_path.bounds.unite(e_path.bounds).area;

      if(area<smallest_area){
        smallest_area = area;
        opt_bounds = e_path.bounds;

        e_path.position = opt_bounds.center;
        // debugView(element, l_path, e_path, delta );
      }
    } 
    
  }

  e_path.position = opt_bounds.center;
  // debugView(element, l_path, e_path, delta );//Debug

  return opt_bounds;
 }

//box around all layer objects where new object can be moved without any intersection
const createNonIntersectingPath = function(e, l){
  let e_w = e.width/2;
  let e_h = e.height/2;
  let l_l = l.left;
  let l_r = l.right;
  let l_t = l.top;
  let l_b = l.bottom;
  return new paper.Path.Rectangle(new paper.Point(l_l-e_w-1, l_t-e_h-1), new paper.Point(l_r+e_w+1, l_b+e_h+1));
}

window.onload = function () {

  window.THREE = THREE;

  createPolyFills();
  initAccordion();  
  initExportOptions();
  
  render3D.setInfoListener(updateProjectInfo);
  render3D.initRendering(dataModel);
  svgPreview.initRendering(dataModel);
  render2D.initRendering(dataModel);
  initTabs();

  initModelList();

  registerEventListeners();
}

const registerEventListeners = function (){
  window.addEventListener('resize', event => {
    onResize();
  })
}

function getRandomInt(max) {
  return Math.floor(Math.random() * max);
}

function createPolyFills(){
  if (!Array.prototype.peek){
    Array.prototype.peek = function(){
        return this[this.length - 1];
    };
  };
}

function readModelFiles(folder){
  let filenames = fs.readdirSync(folder);
  filenames.sort();

  let result = [];
  filenames.forEach(file => {
    if(file.endsWith(".json") && !file.endsWith("Config.json")){
      let data =  loadModelData(folder + "/" + file);
      if(data){
        result.push({"folder":folder, "filename":file, "model":data});
      }
    }
  });
  return result;
}

function readModelFile(file){
  let result = null;
  if(file.endsWith(".json") && !file.endsWith("Config.json")){
    let data =  loadModelData(file);
    if(data){
      result = {"filename":file, "model":data};
    } else {
      result = null;
    }
  }
  return result;
}

function addModelEntry(file){
  let modelList  = jQuery("#modelList");
  let data = readModelFile(file);
  let previewImageDataUrl = data.model.previewImage;
  let modelEntry = document.createElement("DIV");
  modelEntry.setAttribute("class", "modelEntry");
  updateModelListEntry(modelEntry, file, previewImageDataUrl);
  modelList.append(modelEntry);
  currentModelEntryDiv = modelEntry;
  onLoadModel(file);
}

function initModelList(){

  let modelList  = jQuery("#modelList");
  modelList.empty();

  let globalConfig = loadGlobalConfig();
  let lastModel = globalConfig.lastModel;

  let modelFiles = readModelFiles(modelBaseDir);
  let modelFound  = false;
  let isFirstModel  = true;
  
  let cm = null;
  let cf = null;

  modelFiles.forEach(function(data, index){
    let file = data.folder + "/" + data.filename;
    let previewImageDataUrl = data.model.previewImage;

    let modelEntry = document.createElement("DIV");
    modelEntry.setAttribute("class", "modelEntry");
    updateModelListEntry(modelEntry, file, previewImageDataUrl);
    modelList.append(modelEntry);
    if(isFirstModel){
      cm = modelEntry;
      cf = file;
      isFirstModel = false;
    }
    if(!modelFound && data.filename.includes(lastModel, 0)){
      cm = currentModelEntryDiv = modelEntry;
      onLoadModel(file);
      modelFound = true;
    }
  });

  if(!modelFound){
    currentModelEntryDiv = cm;
    onLoadModel(cf);
  }
}

const updateModelListEntry = function(modelEntryDiv, modelFile, previewImageDataUrl){

  if(previewImageDataUrl==null){
    previewImageDataUrl = objectDataModel.previewImage;
  }

  if(modelFile==null){
    modelFile = currentModelFile;
  }

  if(modelEntryDiv==null){
    modelEntryDiv = currentModelEntryDiv;
  }
  let modelEntry = jQuery(modelEntryDiv);
  modelEntry.empty();

  var modelPreviewImage = document.createElement("IMG");
  modelPreviewImage.src = previewImageDataUrl;
  modelEntry.append(modelPreviewImage);
  
  let loadModelButton = document.createElement("button");
  loadModelButton.setAttribute("class", "modelButton");
  loadModelButton.appendChild(modelPreviewImage);
  loadModelButton.onclick = function (element) {
    currentModelEntryDiv = jQuery(element.target).parent().parent();
    onLoadModel(modelFile);
  };
  modelEntry.append(loadModelButton);

}


function createButtonWithLabel(label, buttonText, fnOnButtonPressed){

  var inputDiv = document.createElement("DIV");
  inputDiv.setAttribute("class", "inputWithLabel");
  var lab = document.createElement("LABEL");
  lab.setAttribute("for", label);
  lab.innerHTML = label;
  inputDiv.append(lab);

  let button = document.createElement("button");
  button.setAttribute("id", label);
  button.innerHTML = buttonText;
  button.onclick = function(ev){
    fnOnButtonPressed();
  }
  inputDiv.append(button);
  return inputDiv;
}

function initExportOptions(){
  let exportOptions = jQuery("#exportOptions");
  exportOptions.empty();

  var exportOptionsGroup = document.createElement("DIV");
  exportOptionsGroup.setAttribute("class", "exportGroup");

  var grouplab = document.createElement("LABEL");
  grouplab.setAttribute("class", "groupLabel");

  grouplab.innerHTML = "Manage Current Data Model";
  exportOptionsGroup.append(grouplab);

  exportOptionsGroup.append(createButtonWithLabel("Save model",                  "Save",         onSaveModel));
  exportOptionsGroup.append(createButtonWithLabel("Reload model",                "Reload",       onReloadModel));
  exportOptionsGroup.append(createButtonWithLabel("Reset model to defaults",     "Reset",        onResetModel));
  exportOptionsGroup.append(createButtonWithLabel("Delete model",                "Delete",       onDeleteModel));
  exportOptionsGroup.append(createButtonWithLabel("Duplicate model",             "Duplicate",    onDuplicateModel));
  exportOptions.append(exportOptionsGroup);

  //--------------
  var exportOptionsGroup = document.createElement("DIV");
  exportOptionsGroup.setAttribute("class", "exportGroup");

  var grouplab = document.createElement("LABEL");
  grouplab.setAttribute("class", "groupLabel");

  grouplab.innerHTML = "Export To External File Types";
  exportOptionsGroup.append(grouplab);

  exportOptionsGroup.append(createButtonWithLabel("Export 2D model as SVG",      "Export SVG",   onExportSVG));
  exportOptionsGroup.append(createButtonWithLabel("Export 3D model as PNG",      "Export PNG",   onExportPNG));
  exportOptionsGroup.append(createButtonWithLabel("Export 3D model as GLB",      "Export GLB",   onExportGLB));
  exportOptions.append(exportOptionsGroup);
  //--------------
  var exportOptionsGroup = document.createElement("DIV");
  exportOptionsGroup.setAttribute("class", "exportGroup");

  var grouplab = document.createElement("LABEL");
  grouplab.setAttribute("class", "groupLabel");

  grouplab.innerHTML = "Import/Export Internal Model Data";
  exportOptionsGroup.append(grouplab);
  exportOptionsGroup.append(createButtonWithLabel("Export model data to file",   "Export Model", onSaveModelAs));
  exportOptionsGroup.append(createButtonWithLabel("Import model data from file", "Import Model", onLoadModel));
  // exportOptions.append(createButtonWithLabel("Start Nesting",               "Nest Model ",  onNestModel));
  exportOptions.append(exportOptionsGroup);
}


function getConfigDataById(id){
  for (let data of objectConfigModel.editorData) {
    if (id==data.name){
      return data;
    }
  }
}

function getModelDataById(id){
  for (let data of objectDataModel.modelData) {
    if (id==data.name){
      return data;
    }
  }
}

function updateProjectSettings(){

  if(timeoutHandle){
    clearTimeout(timeoutHandle);
    timeoutHandle = null;
  }
  
  let projectSettings = jQuery("#projectSettings");
  projectSettings.empty();

  objectConfigModel.menu.forEach(function(data1, index1){

    var inputDivGroup = document.createElement("DIV");
    inputDivGroup.setAttribute("class", "inputGroup");

    var grouplab = document.createElement("LABEL");
    grouplab.setAttribute("class", "groupLabel");

    grouplab.innerHTML = data1.description;
    inputDivGroup.append(grouplab);


    let desc = data1.description; 
    data1.entries.forEach(function(id,i){
      let data = getConfigDataById(id);
      let description = data.description; //"Material Thickness"

      if(data.shortDescription!==null && data.shortDescription!==undefined){
        description = data.shortDescription;
      }
      let name = data.name; //"materialThickness"
      var inputDiv = document.createElement("DIV");
      inputDiv.setAttribute("class", "inputWithLabel");
      var lab = document.createElement("LABEL");
      lab.setAttribute("for", name);
      lab.innerHTML = description;
      inputDiv.append(lab);
      let def = getAttribute(objectDataModel, name);
      if(def === null || def === undefined || def === ""){
        def = data.def;
      }
      if(data.type=="text"){
        var x = document.createElement("INPUT");
        x.setAttribute("id", name);
        x.setAttribute("type", "text");
        x.setAttribute("value", def);

        inputDiv.append(x);
    
        x.addEventListener('input', function(element){
          if(this.value===null || this.value===undefined || this.value === ""){
            return;
          }
          onProjectSettingsChanged(element);
        });
      } else if(data.type=="button"){
        lab.innerHTML = data.description;
        var x = document.createElement("INPUT");
        x.setAttribute("id", name);
        x.setAttribute("type", "button");
        x.setAttribute("value", def);
        x.addEventListener("click", function(element){
            let functionName = data.onclick;
            let modelName = objectConfigModel.modelName;
            let currentmodel = require("./../components/generators/"+modelName);
            // this = button
            let x = eval('currentmodel.' +modelName +'.'+functionName+'(objectDataModel)');
            x.then(function(){
              let value = getAttribute(objectDataModel, data.name);
              element.target.value = value;
              onProjectSettingsChanged(element);
            });
          }
        );
        inputDiv.append(x);
      } else if(data.type=="boolean"){
          var x = document.createElement("INPUT");
          x.setAttribute("id", name);
          x.setAttribute("type", "checkbox");
          x.checked = def;
          inputDiv.append(x);
          x.addEventListener('input', function(element){
            onProjectSettingsChanged(element);
          });
      } else {
        let max = data.max;
        let min = data.min;
        let step = data.step;
        var x = document.createElement("INPUT");
        x.setAttribute("id", name);
        x.setAttribute("type", "number");
        x.setAttribute("value", def);
        x.setAttribute("step", step);
        inputDiv.append(x);
    
        x.addEventListener('input', function(element){
            if(this.value===null || this.value===undefined || this.value === ""){
              return;
            }
            let val = parseFloat(this.value);
            if(val>max){
              val = max;
              this.value = val;
            }
            if(val<min){
              val = min;
              this.value = val;
            }
            onProjectSettingsChanged(element);
        });
      }
      inputDivGroup.append(inputDiv);

    });

    projectSettings.append(inputDivGroup);
  });



}

function updateProjectInfo(data){
  let lampSize = data.dimension;
  if(lampSize){
    let projectInfo = jQuery("#projectInfo");
    projectInfo.empty();

    var infoDivGroup = document.createElement("DIV");
    infoDivGroup.setAttribute("class", "infoGroup");

    var grouplab = document.createElement("LABEL");
    grouplab.setAttribute("class", "groupLabel");

    grouplab.innerHTML = "General Info";
    infoDivGroup.append(grouplab);
  
    infoDivGroup.append(createInfoField("infoAllLength", "Object Length", Math.round(lampSize.z)));
    infoDivGroup.append(createInfoField("infoAllWidth", "Object Width", Math.round(lampSize.x)));
    infoDivGroup.append(createInfoField("infoAllHeight", "Object Height", Math.round(lampSize.y)));
    
    projectInfo.append(infoDivGroup);
  }
}

function createInfoField(id, label, value){
  var inputDiv = document.createElement("DIV");
  inputDiv.setAttribute("class", "inputWithLabel");
  var lab = document.createElement("LABEL");
  lab.setAttribute("for", id);
  lab.innerHTML = label;
  inputDiv.append(lab);

  var x = document.createElement("INPUT");
  x.setAttribute("id", id);
  x.setAttribute("readonly", "true");
  x.setAttribute("disabled", "true");
  x.setAttribute("type", "text");
  x.setAttribute("value", value);
  inputDiv.append(x);
  return inputDiv;
}

function onProjectSettingsChanged(element){
  if(timeoutHandle){
    clearTimeout(timeoutHandle);
    timeoutHandle = null;
  }
  let id = element.target.id;
  if(element.target.type==="text"){
    let val = element.target.value;
    setAttribute(objectDataModel, id, val);
  } else if(element.target.type==="checkbox"){
      let val = element.target.checked;
      setAttribute(objectDataModel, id, val);
  } else if(element.target.type==="button"){
    //do nothing here
  } else {
    let val = parseFloat(element.target.value);
    setAttribute(objectDataModel, id, val);
  }

  timeoutHandle = setTimeout(updateModel, 500);
}

function initModel(){
  let modelName = objectConfigModel.modelName;
  let currentmodel = require("./../components/generators/"+modelName);
  var modelInstance = eval('new currentmodel.' +modelName +'()');//create model instance dynamically . e.g. new LampModelSphere()
  let  model = modelInstance.createModel(objectDataModel);
  dataModel.setModel(model);
  updateElementPositionsToDataModel(objectDataModel);
  svgPreview.updateRendering();
  render3D.zoomToScreen();
  render3D.updateRendering();
  render2D.updateRendering();
}

function updateModel(){
  let modelName = objectConfigModel.modelName;
  let currentmodel = require("./../components/generators/"+modelName);
  var modelInstance = eval('new currentmodel.' +modelName +'()');//create model instance dynamically . e.g. new LampModelSphere()
  let  model = modelInstance.createModel(objectDataModel);
  dataModel.setModel(model);
  updateElementPositionsToDataModel(objectDataModel);
  svgPreview.updateRendering();
  render3D.updateRendering();
  render2D.updateRendering();
}

function loadGlobalConfig(){
  try { 
    let strJSON = fs.readFileSync(modelBaseDir + "//..//GlobalConfig.json" );
    return JSON.parse(strJSON);
  }
  catch(e) {  }
  return {lastModel:"############"};
}

function saveGlobalConfig(globalConfig){
  let strJSON = JSON.stringify(globalConfig);
  fs.writeFileSync(modelBaseDir + "//..//GlobalConfig.json", strJSON);
}

function loadModelConfig(configName){
  return require('./../../assets/models/defaults/'+configName+'.json');
}

function loadModelData(file){
  let objectDataStr = fs.readFileSync(file, {encoding:'utf-8', flag:'r'}); 
  if(objectDataStr){
    return JSON.parse(objectDataStr);
  } else {
    return null;
  }
}

function setAttribute(jsonConfigModel, key, val){
  let array = jsonConfigModel.modelData;
  for(var idx =0;idx<array.length;idx++) {
      let v = array[idx];
      if(v['name'] == key){
          v['value'] = val;
          break;
      }
  }
}

function getAttribute(jsonConfigModel, key){
  let array = jsonConfigModel.modelData;
  for(var idx=0;idx<array.length;idx++) {
      let v = array[idx];
      if(v['name'] == key){
          return v['value'];
      }
  }
  return null;
}

function initAccordion(){
  var acc = document.getElementsByClassName("accordion");
  for (var i = 0; i < acc.length; i++) {
    acc[i].addEventListener("click", function() {
      this.classList.toggle("active");
      var panel = this.nextElementSibling;
      if (panel.style.display === "block") {
        panel.style.display = "none";
      } else {
        panel.style.display = "block";
      }
    });
  }
}

function initTabs(){
  var tablinks = document.getElementsByClassName("tablink");
  var selectedTab = tablinks[tablinks.length-1];
  var event = {
    currentTarget : selectedTab
  }
  openTab(event, 'main3DPreview');
}

function openTab(evt, _tabName) {
  tabName = _tabName;

  if(tabName == "mainSVGPreview"){
    render2D.stopRendering();
    render3D.stopRendering();
  }
  if(tabName == "main3DPreview"){
    render2D.stopRendering();
    svgPreview.disableRendering();
  }
  if(tabName == "main2DPreview"){
    render3D.stopRendering();
    svgPreview.disableRendering();
  }

  var i, tabcontent, tablinks;
  tabcontent = document.getElementsByClassName("tabcontent");
  for (i = 0; i < tabcontent.length; i++) {
    tabcontent[i].style.display = "none";
  }
  tablinks = document.getElementsByClassName("tablink");
  for (i = 0; i < tablinks.length; i++) {
    tablinks[i].className = tablinks[i].className.replace(" active", "");
  }
  document.getElementById(tabName).style.display = "inline";
  evt.currentTarget.className += " active";

  if(tabName == "mainSVGPreview"){
    svgPreview.updateRendering(dataModel);
  }
  if(tabName == "main3DPreview"){
    render3D.startRendering();
  }
  if(tabName == "main2DPreview"){
    render2D.startRendering();
  }
}

const onResize = function (){
  if(tabName == "mainSVGPreview"){
    svgPreview.resize();
  }
  if(tabName == "main3DPreview"){
    render3D.resize();
  }
  if(tabName == "main2DPreview"){
    render2D.resize();
  }
}

