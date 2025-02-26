const jQuery = require('jquery')
const THREE = require('three')
const {Utils}  = require('./shared/utils')
const fs = require('fs');

let tabHeader = jQuery(".tab");
let tabPanel = jQuery("#main2DPreview");

let renderer;
let dataModel;
let camera;
let scene;
let group;

let press = null;
let sensitivityMove = 0.8 
let sensitivityZoom = 0.08;
let modelUpdated;
let modelInitialized;
let width;
let height;
let aspectRatio;

let raycaster = null;
let mouse = new THREE.Vector2();
let selected  = false;
let selectedObject = null;
let selectedElement = null;
let mouseDownX = null;
let mouseDownY = null;
let elementDownX = null;
let elementDownY = null;
let cameraPositionDownX = null;
let cameraPositionDownY = null;

const initRendering   = function (_dataModel) {
  modelInitialized = true;
  dataModel = _dataModel;
  width = getWidth();
  height = getHeight();
  aspectRatio = width / height;
  camera = createCamera();
  scene = createScene();
  raycaster = new THREE.Raycaster();
  renderer = createRenderer(); 
  registerEventListeners();
  onResize();
}

const updateRendering  = function () {
  modelUpdated=true;
  onResize();
}

const startRendering = function(){
  if(renderer!=null){
    renderer.setAnimationLoop(animation);
    onResize();
  }
}

const stopRendering = function(){
  if(renderer!=null){
    renderer.setAnimationLoop(null);
    onResize();
  }
}

const createModel = function(){
  let group = new THREE.Group();
  updateModel(group);
  return group;
}

const updateModel = function(group){  
  let model = dataModel.getModel();
  let textureCache = dataModel.getTextureCache();
  let viewModel = model.viewModel;
  let viewModelElements = viewModel.elements;
  const lampGroup = new THREE.Group();
  viewModelElements.forEach(function(viewModelElement, index){
    viewModelElement.mesh = null;
  });
  viewModelElements.forEach(function(viewModelElement, index){
    let meshGroup = new THREE.Group();
    let mesh = viewModelElement.mesh;
    if(mesh===null){
      let texture = textureCache[viewModelElement.texture];
      let normalMap = textureCache["#normals#"+viewModelElement.texture];
      let roughnessMap = textureCache["#roughness#"+viewModelElement.texture];
      let path = viewModelElement.referenceElement.path;
      let color = viewModelElement.color;
      let opacity = viewModelElement.opacity;
      mesh = Utils.loadMeshFromPaperPath(path, viewModelElement.materialThickness, false, texture, color, opacity, normalMap, roughnessMap );
      viewModelElement.mesh = mesh;
    } else {
      mesh = viewModelElement.mesh.clone();
    }
    
    meshGroup.add(mesh);
    let translation = viewModelElement.position2D;
    meshGroup.renderOrder = 5;
    meshGroup.position.x = translation.x;
    meshGroup.position.y = translation.y;
    lampGroup.add(meshGroup);
  });

  group.children = [];
  group.add(lampGroup);
  return group;
}


const createRenderer = function(){
  let renderer = new THREE.WebGLRenderer( { antialias: true } );
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMapSoft = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; 
  return renderer;
}

const createScene = function(){
  let scene = new THREE.Scene();
  scene.background = new THREE.Color( 0x222244 );
  return scene;
}


const addBackground = function(scene){
  let size = 3000;
  const planeGeometry = new THREE.PlaneGeometry(size,size,10,10);
  const planeMaterial = new THREE.MeshStandardMaterial({color:0x333377});

  const plane = new THREE.Mesh(planeGeometry, planeMaterial);
  plane.renderOrder = 10;
  plane.position.setZ(0);
  plane.receiveShadow = true;
  scene.add(plane);

  let sizeHelper = size-100;
  var helper = new THREE.GridHelper( sizeHelper, sizeHelper/10, new THREE.Color(0x111111), new THREE.Color(0x111111) );
  helper.renderOrder = 20;
  helper.position.setZ(0);
  helper.rotation.x = Math.PI / 2;
  scene.add( helper );

  helper = new THREE.GridHelper( sizeHelper, sizeHelper/100, new THREE.Color(0x112222), new THREE.Color(0x112222) );
  helper.renderOrder = 21;
  helper.position.setZ(0);
  helper.rotation.x = Math.PI / 2;
  scene.add( helper );
}

const addHemisphereLight = function(scene){
  const light2 = new THREE.HemisphereLight( 0xffaaaa, 0x080820, 0.8 );
  scene.add( light2 );
}


const addDirectionalLight = function(scene){
  const directionalLight = new THREE.DirectionalLight( "#FFFFFF", 0.2 );  
  directionalLight.castShadow = true;
  directionalLight.shadow.radius = 100;
  directionalLight.position.set(10,10,100);
  directionalLight.target.position.set(0, 0, 0);
  directionalLight.shadow.camera.left = -400;
  directionalLight.shadow.camera.right = 400;
  directionalLight.shadow.camera.top = 400;
  directionalLight.shadow.camera.bottom = -400;
  directionalLight.shadow.mapSize.set( 4096, 4096);

  scene.add(directionalLight);
  // scene.add(directionalLight.target);
  //  const helper3 = new THREE.CameraHelper( directionalLight.shadow.camera );
  //  scene.add( helper3 );
}

const registerEventListeners = function (){
  renderer.domElement.addEventListener('mousemove', event => {
    var rect = event.target.getBoundingClientRect();
    var x = event.clientX - rect.left;
    var y = event.clientY - rect.top;  
    mouse.x = ( x / getWidth() ) * 2 - 1;
    mouse.y = - ( y / getHeight() ) * 2 + 1;

    if(press==null){ return }

    if(press == 0){

      if(selectedElement){
        let targetZ = selectedElement.materialThickness;
        let pos3DMouseDown = Utils.convertMouseToWorld(camera, mouseDownX, mouseDownY, rect.width, rect.height, targetZ);
        let pos3D = Utils.convertMouseToWorld(camera, x, y, rect.width, rect.height, targetZ);
        let newX = elementDownX - (pos3DMouseDown.x-pos3D.x);
        let newY = elementDownY - (pos3DMouseDown.y-pos3D.y);
        selectedElement.position2D = new paper.Point(newX, newY);
        let obj = selectedObject.parent;
        obj.position.x  = newX;
        obj.position.y  = newY;
      } else {
        let targetZ = 0;
        let pos3DMouseDown = Utils.convertMouseToWorld(camera, mouseDownX, mouseDownY, rect.width, rect.height, targetZ);
        let pos3D = Utils.convertMouseToWorld(camera, x, y, rect.width, rect.height, targetZ);
        let newX = cameraPositionDownX + (pos3DMouseDown.x-pos3D.x);
        let newY = cameraPositionDownY + (pos3DMouseDown.y-pos3D.y);
        camera.position.x = newX;   
        camera.position.y = newY;
      }
      render();
    }
    
  })

  renderer.domElement.addEventListener('mousedown', (event) => {
      press = event.button 

      //save original mouse down positions
      var rect = event.target.getBoundingClientRect();
      mouseDownX = event.clientX - rect.left;
      mouseDownY = event.clientY - rect.top;  

      //raycaster
    raycaster.setFromCamera( mouse, camera );

    const intersects = raycaster.intersectObjects( group.children);
    for ( let i = 0; i < intersects.length; i ++ ) {
      if(press==0 && !selected){
        selected = true;
        let next = onObjectClicked(intersects[ i ]);
        if(next==false){
          break;
        }
      } else {
        onObjectClicked([]);
      }
    }

    if(selectedElement){
      elementDownX = selectedElement.position2D.x;
      elementDownY = selectedElement.position2D.y;
      cameraPositionDownX = null;
      cameraPositionDownY = null;
    } else {
      elementDownX = null;
      elementDownY = null;
      cameraPositionDownX = camera.position.x;
      cameraPositionDownY = camera.position.y;
    }
    

    render();
  })
  renderer.domElement.addEventListener('mouseup', () => { press = null; selected = false; selectedElement = null; selectedObject = null;})
  renderer.domElement.addEventListener('mouseleave', () => { press = null; selected = false; selectedElement = null; selectedObject = null;})
  renderer.domElement.addEventListener('mousewheel', event => {
    camera.position.z -= event.wheelDelta * sensitivityZoom;
    if(camera.position.z<20){
      camera.position.z = 20;
    }
    if(camera.position.z>3000){
      camera.position.z = 3000;
    }
    render();
  })
}



const getWidth  = function(){
  let width = tabPanel.innerWidth() -2;
  if(width<100){
    width=100;
  }
  return width;
}

const getHeight  = function(){
  let height = tabPanel.innerHeight()-2;
  if(height<100){
    height=100;
  }
  return height;
}

const createCamera = function(){
  let camera = new THREE.PerspectiveCamera( 70, aspectRatio, 0.01, 3000 );
  camera.position.z = 750;
  return camera;
}

function animation( time ) {
  if(modelInitialized){
    modelInitialized = false;
    var promiseLoadTextures = Utils.p_loadTextures(dataModel);
    promiseLoadTextures.then((results) => {
      group = createModel();
      scene.add(group);
      addHemisphereLight(scene);
      addDirectionalLight(scene);
      addBackground(scene);
      tabPanel.empty();
      tabPanel.append(renderer.domElement)
      render();
    });
  } else if(modelUpdated){
    modelUpdated = false;
    var promiseLoadTextures = Utils.p_loadTextures(dataModel);
    promiseLoadTextures.then((results) => {
      updateModel(group);
      render();
    });
  } 
}

const render = function(){    
  if(camera!=null && scene !=null && renderer !=null){    
    renderer.render( scene, camera );
  }
}

const onObjectClicked = function(e){
  let childs = getAllObjects();

  let isObjectSelected = false;
  for(let i=0; i< childs.length; i++){
    let c = childs[i];
    let o = e.object;
    if(c===o){
      isObjectSelected = true;
      break;
    } 
  }

  if(isObjectSelected){
    let model = dataModel.getModel();
    let viewModel = model.viewModel;
    let viewModelElements = viewModel.elements;

    for(let i=0; i< childs.length; i++){
      let c = childs[i];
      if(c==null){
        continue;
      }
      let o = e.object;
      if(c===o){
        selectedObject = o;
        selectedElement = viewModelElements[i];
      }
    }
  } else {
    selectedObject = null;
    selectedElement = null;
    for(let i=0; i< childs.length; i++){
      let c = childs[i];
      if(c==null){
        continue;
      }
    }
  }
  
  return false;
}

const getAllObjects = function(){
  let resultList = [];
  let childs = group.children[0].children;
  for(let i=0; i< childs.length; i++){
    let c = childs[i].children[0];
    resultList.push(c);
  }
  return resultList;
}

const onResize = function(){
  if(camera!=null && scene !=null && renderer !=null){    
    width = getWidth();
    height = getHeight();
    aspectRatio = width / height;
    camera.aspect = aspectRatio;
    camera.updateProjectionMatrix();

    renderer.setSize( width, height );
    renderer.render( scene, camera );
  }
  render();
}

const resize = function(){
  onResize();
}

exports.resize = resize;
exports.initRendering  = initRendering;
exports.updateRendering  = updateRendering;
exports.startRendering = startRendering;
exports.stopRendering = stopRendering;
