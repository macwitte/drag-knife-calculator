const jQuery = require('jquery')
const THREE = require('three')

let enabled = true;
let tabHeader  = jQuery(".tab");
let tabPanel = jQuery("#mainSVGPreview");
let dataModel;

const initRendering   = function (dM) {
  dataModel = dM;
}

const updateRendering  = function () {
  enabled = true
  updateModel(dataModel);
}

const updateModel  = function () {
  let svg = dataModel.getModel().exportSVG(1,"mm", false, 0.2);
  tabPanel.empty();
  tabPanel.append(svg); 
}

const setGroup = function (group1, group2) {
  let svg = exportSVG(group1, group2, 1,"mm");
  tabPanel.empty();
  tabPanel.append(svg); 
}

const exportSVG = function(paperLayer, paperPath, withViewboxScale, unit) {
  withViewboxScale = withViewboxScale || 1.0;
  unit = unit || "mm";
  let scale = 0.2;
  let SVG_NAMESPACE_URI = "http://www.w3.org/2000/svg";
  let doc = window.document.createElementNS(SVG_NAMESPACE_URI, "svg");
  let svgRoot = doc.getRootNode();

  let path = paperPath.clone({deep:true});
  path.strokeWidth = 0.2;
  path.strokeColor = '#000000';
  path.fillColor = '#00aa00';
  path.fillColor.alpha = 0.1;
    
  let layer1 = paperLayer.clone({deep:true});
  layer1.strokeWidth = 0.2;
  layer1.strokeColor = '#000000';
  layer1.fillColor = '#0000aa';
  layer1.fillColor.alpha = 0.1;

  let layer = new paper.Group(path, layer1);
  layer.scale(scale,scale);
  let allWidth = layer.bounds.width;
  let allHeight = layer.bounds.height;
  layer.position.x = allWidth/2;
  layer.position.y = allHeight/2;
  
  let layerGroup = layer.exportSVG();
  svgRoot.appendChild(layerGroup);
  svgRoot.setAttribute("width", ""+allWidth+unit);
  svgRoot.setAttribute("height", ""+allHeight+unit);
  svgRoot.setAttribute("viewBox", "0 0 " + (withViewboxScale * allWidth) +" "+ (withViewboxScale * allHeight) );

  return doc;
}


const onResize = function(){
 
}

const resize = function(){
  onResize();
}

const disableRendering = function(){
  enabled = false;
}

exports.setGroup          = setGroup;
exports.updateRendering   = updateRendering;
exports.initRendering     = initRendering;
exports.resize            = resize;
exports.disableRendering  = disableRendering;
