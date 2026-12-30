const jQuery = require('jquery')
const THREE = require('three')
const paper = require('paper')
const fs = require('fs')

const lineReader = require('line-reader')

const {GLTFExporter}  = require('../three/examples/js/exporters/GLTFExporter')
const {Utils, AssetUtils, PointUtils}  = require('./shared/utils')

let tabHeader = jQuery(".tab");
let tabPanel = jQuery("#main3DPreview");

let rendererPreview;
let renderer;
let dataModel;
let camera;
let scene;
let group;

let press = null;
let sensitivity = 0.005; 
let sensitivityZoom = 0.008; 
let enableAnimation = true;
let width;
let height;
let aspectRatio;

let raycaster = null;
let mouse = new THREE.Vector2();
let objectGroup;
let selected  = false;

let scaleFactor = 0.05;

let updateInfoListener = null;
let zoomModelToScreen = true;

const createSceneGraph = function(dataModel, scaleFactor){

  
  let strData = fs.readFileSync(__dirname + "//sample.txt" );

  let headMovementGroup = new THREE.Group();

  lineReader.eachLine(__dirname + "//sample.txt", function(text, last) {
    
    //"text" is equal to the contents of the text file Test.txt

    //parse line

    //commands

    let jsonCommand = jsonize(text);

    //remove all whitespaces
    let line = text.replaceAll(/\s/,"");
    if(line.length==0){
      console.log("Empty line");
    } else {
      let char = line.at(0);
      switch(char){
        case '(' : console.log("Comment:" + text); break;
        case ')' : break;
        case 'N' : 

        break;
        default:
          console.log("Unknown command: " + text);
      }

    }


    if(text.match(/(.*)/)) {
      console.log("Comment:" + text);
    } else {
      let token = text.split(/[A-Za-z]/);

    }
    
    

    


    //https://threejs.org/docs/#api/en/extras/curves/CubicBezierCurve3
    //https://machmotion.com/documentation/Software/Mach3/Mach3%20G-Code%20Manual.pdf
    //curve = convertToCurve(text)


    //headMovementGroup.add(curve);
  });

  //scene.add(headMovementGroup)
  //scene.add(head)
  //scene.add(dragknifeTipPath)




  //-------------
  let model = dataModel.getModel();
  let textureCache = dataModel.getTextureCache();

  let viewModel = model.viewModel;

  return new Promise(function(resolve,reject){

    //create scene 
    let scene = new THREE.Scene();
    scene.background = new THREE.Color( 0x222222 );

    //create Assets
    let assetLoaderPromises = AssetUtils.p_loadAssets(dataModel);

    //create Textures
    let textureLoaderPromises = Utils.p_loadTextures(dataModel);
    
    let promises = [textureLoaderPromises, assetLoaderPromises];

    Promise.all(promises).then((results) => {
      let assetGroup = results[1];
      assetGroup.scale.multiplyScalar( scaleFactor  );

      //create object without assets
      let objectGroup = new THREE.Group();
      let viewModelElements = viewModel.elements;
      viewModelElements.forEach(function(viewModelElement, index){
        let meshGroup = new THREE.Group();
        let texture = textureCache[viewModelElement.texture];
        let normalMap = textureCache["#normals#"+viewModelElement.texture];
        let roughnessMap = textureCache["#roughness#"+viewModelElement.texture];
        let path = viewModelElement.referenceElement.path;
        let color = viewModelElement.color;
        let opacity = viewModelElement.opacity;
        let mesh = Utils.loadMeshFromPaperPath(path, viewModelElement.materialThickness, true, texture, color, opacity, normalMap,roughnessMap);
        viewModelElement.mesh = mesh;

        meshGroup.add(mesh);
        Utils.applyRotation(viewModelElement, meshGroup);
        Utils.applyTranslation(viewModelElement, meshGroup);

        objectGroup.add(meshGroup);
      });
      objectGroup.scale.multiplyScalar( scaleFactor );
            
      //create whole object with assets
      let group = new THREE.Group();
      group.add(objectGroup);
      if(assetGroup!=null && viewModel.assets!=null && viewModel.assets.length>0){
        group.add(assetGroup);
      }

      let rX = group?group.rotation.x:0;
      let rY = group?group.rotation.y:0;
      group.rotation.x = rX;
      group.rotation.y = rY;
      scene.add(group);
      scene.add(createHemisphereLight());
      scene.add(createDirectionalLight());
      scene.add(createBackground());

      //preserve material
      let childs = getAllObjects(objectGroup);
      for(let i=0; i< childs.length; i++){
        let c = childs[i];
        if(c===null || c.material===null){
          continue;
        }
        c.material.transparentOrig = c.material.transparent;
        c.material.colorOrig = c.material.color;
        c.material.opacityOrig = c.material.opacity;
      }

      resolve({scene:scene, group:group, objectGroup:objectGroup});      
    });
  }); 
      
}

const jsonize = function(str){
  
  if(str===null || str.length==0){
    return [];
  }

  let resultArray = [];

   let c = [
    { "cmd":"G1", "args": {"X":1.5, "Y":5.6} },
    { "cmd":"()", "args": "text" },
    { "cmd":"%",  "args": "text" },
    { "cmd":"//", "args": "text" },
    { "cmd":"N",  "args": "160" }
  ];

  
  let cmd = null;
  
  for(let idx=0;idx<str.length;idx++){
    let char = str[idx];
    switch(char){
      case ' ' : break;
      case 'N' : idx = parse_N(idx, str, (obj)=>{ resultArray.push(obj) }); break;
      case 'G' : idx = parse_G(idx, str, (obj)=>{ resultArray.push(obj) }); break;
      case '%' : idx = parse_C(idx, str, (obj)=>{ resultArray.push(obj) }); break;
      case '/' : idx = parse_C(idx, str, (obj)=>{ resultArray.push(obj) }); break;
      case '(' : idx = parse_C(idx, str, (obj)=>{ resultArray.push(obj) }); break;
      default:
        console.log("Unknown character: " + char + " at line: " + str + " at index: " + idx);
    }
  }

}

const parse_N = function(idx_from, str, fn){
  let cmd = { "cmd":"N",  "args": "" };

  for(let idx=idx_from;idx<str.length;idx++){
    let char = str[idx];
    if(char===" ")continue;
    if(char.matches(/[0-9]/)){
      cmd.args += char;
    }
    break;
  }

  fn(cmd);
  return idx;
}

const parse_G = function(idx_from, str, fn){
}

const parse_C = function(idx_from, str, fn){
}

const zoomToScreen = function(){
  zoomModelToScreen = true;
}
const initRendering   = function (_dataModel) {
  scene  = null;
  dataModel = _dataModel;
  width = getWidth();
  height = getHeight();
  aspectRatio = width / height;
  camera = createCamera(aspectRatio);
  raycaster = new THREE.Raycaster();
  rendererPreview = createRenderer(); 
  renderer = createRenderer(); 
  tabPanel.empty();
  tabPanel.append(renderer.domElement)
  registerEventListeners();
  modelInitialized = true;
}

const updateRendering  = function () {
  scene  = null;

  createSceneGraph(dataModel, scaleFactor).then((data) => {
    let rX = group?group.rotation.x:0;
    let rY = group?group.rotation.y:0;
    group = data.group;
    group.rotation.x = rX;
    group.rotation.y = rY;
    objectGroup = data.objectGroup;
    if(enableAnimation){
      group.rotation.x += 0.00;
      group.rotation.y += 0.002;
    }
    scene = data.scene;
    if(zoomModelToScreen){
      zoomModelToScreen = false;
      group.rotation.x = 0;
      group.rotation.y = 0;
      width = getWidth();
      height = getHeight();
      aspectRatio = width / height;
      camera = createCamera(aspectRatio);
      fitCameraToObject(camera, objectGroup);
    }
    callInfoListener();
  });
}

const startRendering = function(){
    renderer.setAnimationLoop(animation);
}

const stopRendering = function(){
    renderer.setAnimationLoop(null);
}

const createRenderer = function(){
  let renderer = new THREE.WebGLRenderer( { antialias: true } );
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMapSoft = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; 
  renderer.sortObjects = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.0;
  return renderer;
}

const createScene = function(){
  let scene = new THREE.Scene();
  scene.background = new THREE.Color( 0x222222 );
  return scene;
}

const addBackground = function(scene){
  const sphere = createBackground();
  scene.add(sphere);
}

const createBackground = function(){
  const sphereMaterial = new THREE.MeshStandardMaterial( {
   color: 0x111144,
   side: THREE.BackSide
  } );
  const sphereGeometry = new THREE.SphereGeometry(200, 24, 24);
  const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
  sphere.receiveShadow = false;
  return sphere;
}

const addHemisphereLight = function(scene){
  let old = hemisphereLight;
  hemisphereLight = createHemisphereLight()
  scene.add(hemisphereLight);
  scene.remove(old);
}

const createHemisphereLight = function(){
  return new THREE.HemisphereLight( 0xffaaaa, 0x080820, 0.5 );
}

const addDirectionalLight = function(scene){
  let old = directionalLight;
  directionalLight = createDirectionalLight(); 
  scene.add(directionalLight);
  scene.remove(old);
}

const createDirectionalLight = function(){
  let directionalLight = new THREE.DirectionalLight( 0xFFFFFF, 0.2 );  
  directionalLight.castShadow = true;
  directionalLight.shadow.radius = 100;
  directionalLight.position.set(10,10,10);
  directionalLight.target.position.set(0, 0, 0);
  directionalLight.shadow.camera.left = -40;
  directionalLight.shadow.camera.right = 40;
  directionalLight.shadow.camera.top = 40;
  directionalLight.shadow.camera.bottom = -40;
  directionalLight.shadow.mapSize.set( 4096, 4096);
  return directionalLight;
}

const registerEventListeners = function (){

  renderer.domElement.addEventListener('mousemove', event => {

    //for raycaster
    var rect = event.target.getBoundingClientRect();
    var x = event.clientX - rect.left;
    var y = event.clientY - rect.top;  
    mouse.x = ( x / getWidth() ) * 2 - 1;
	  mouse.y = - ( y / getHeight() ) * 2 + 1;

    //for move
    if(press==null){ return }
    if(press == 0){
      group.rotation.y += event.movementX * sensitivity;
      group.rotation.x += event.movementY * sensitivity;
      camera.lookAt(0,0,0);
      render();
    }   
  })

  renderer.domElement.addEventListener('mousedown', (event) => {
      press = event.button 
      if(press == 2){
        enableAnimation = true;
      } else if(press == 0){
        enableAnimation = false;
      }
  })
  renderer.domElement.addEventListener('mouseup', () => { press = null; selected = false; })
  renderer.domElement.addEventListener('mouseleave', () => { press = null; selected = false;  })
  renderer.domElement.addEventListener('mousewheel', event => {
    camera.position.z -= event.wheelDelta * sensitivityZoom;
    if(camera.position.z<5){
      camera.position.z = 5;
    }
    if(camera.position.z>100){
      camera.position.z = 100;
    }
    camera.lookAt(0,0,0);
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
  let height = tabPanel.innerHeight()- 2;
  if(height<100){
    height=100;
  }
  return height;
}

const createCamera = function(aspectRatio){
    let camera = new THREE.PerspectiveCamera( 45, aspectRatio, 1, 1000 );
    camera.position.set(0, 0, 20);
    camera.lookAt(0,0,0);
    return camera;
}

function animation( time ) {
  if(enableAnimation && group){
    group.rotation.x += 0.00;
    group.rotation.y += 0.002;
  } 
  render();
}

const render = function(){
  if(camera!=null && scene !=null && renderer !=null){    
    //render
    width = getWidth();
    height = getHeight();
    aspectRatio = width / height;
    camera.aspect = aspectRatio;
    camera.updateProjectionMatrix();

    //raycaster
    raycaster.setFromCamera( mouse, camera );

    const intersects = raycaster.intersectObjects( scene.children );
    for ( let i = 0; i < intersects.length; i ++ ) {
      if(press==0 && !selected){
        selected = true;
        let next = onObjectClicked(intersects[ i ]);
        if(next==false){
          break;
        }
      } else {
        if(enableAnimation){
          onObjectClicked([]);
        }
      }
    }

    renderer.setSize( width, height );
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
    for(let i=0; i< childs.length; i++){
      let c = childs[i];
      if(c==null){
        continue;
      }
      let o = e.object;
      if(c===o){
        c.material.transparent = false;
        c.material.opacity = 1.0; 
        c.material.color = new THREE.Color( 0xFF0000 );
      } else {
        c.material.transparent = true;
        c.material.opacity = 0.5; 
        c.material.color = new THREE.Color( 0xAAAAFF );
      }
    }
  } else {
    for(let i=0; i< childs.length; i++){
      let c = childs[i];
      
      c.material.transparent = c.material.transparentOrig;
      c.material.color = c.material.colorOrig;
      c.material.opacity = c.material.opacityOrig;
    }
  }
  
  return false;
}

const getAllObjects = function(objectGroup_){
  objectGroup_ = objectGroup_ || objectGroup;
  let resultList = [];
  let childs = objectGroup_.children;
  for(let i=0; i< childs.length; i++){
    let c = childs[i].children[0];
    resultList.push(c);
  }
  return resultList;
}

const fitCameraToObject = function ( camera, object) {	
  
  const boundingBox = new THREE.Box3().setFromObject( object, true );
  // var helper = new THREE.Box3Helper(boundingBox, 0xff0000);
  // scene.add(helper);

  const center = boundingBox.getCenter(new THREE.Vector3());
  const size = boundingBox.getSize(new THREE.Vector3());
  let aspect = camera.aspect;

  let width = size.x;
  let height = size.y;
  let zNear = center.z + (size.z/2);
  if(width/height>aspect){
    height = width/aspect;
  }
  const fov = PointUtils.toRadians(camera.fov);
  let cameraZ = zNear + (height / 2 / Math.tan (fov / 2));
  camera.position.x = 0;
  camera.position.y = 0;
  camera.position.z = cameraZ;
  camera.updateProjectionMatrix();
  camera.lookAt( center );
}

const renderPreviewImage = function(width, height){
  let cameraPreview = camera.clone();
  width = width || 343;
  height = height || 234;
  let aspectRatio = width / height;
  cameraPreview.aspect = aspectRatio;
  cameraPreview.position.y = cameraPreview.position.z / 2;

  fitCameraToObject(cameraPreview, objectGroup);
  rendererPreview.setSize( width, height );
  rendererPreview.render( scene, cameraPreview );
  let imgData = rendererPreview.domElement.toDataURL();
  return imgData;
}

const exportGltf = function(fnOnOk){
  const exporter = new GLTFExporter();
  exporter.parse(
    scene,
    function ( gltf ) {
      fnOnOk(gltf);
    },
    // called when there is an error in the generation
    function ( error ) {
      console.log( 'An error happened' );
    },
    {binary:true}
  );
}

const onResize = function(){
  render();
}.bind(this);

const resize = function(){
  onResize();
}

const callInfoListener = function(){
  if(updateInfoListener){
    updateInfoListener({
      "dimension": getObjectSize()
    })
  }
}

const setInfoListener = function(fnListener){
  updateInfoListener = fnListener;
}

const getObjectSize = function(){
  if(objectGroup){
    let clone = objectGroup.clone();
    clone.rotation = new THREE.Vector3(0.0, 0.0, 0.0);
    let bb = new THREE.Box3().setFromObject(clone);
    let vec = bb.getSize(new THREE.Vector3());
    return vec.multiplyScalar(1.0/scaleFactor);
  }
  return null;
}

exports.setInfoListener = setInfoListener;
exports.initRendering  = initRendering;
exports.updateRendering  = updateRendering;
exports.startRendering = startRendering;
exports.stopRendering = stopRendering;
exports.renderPreviewImage = renderPreviewImage;
exports.exportGltf  = exportGltf;
exports.resize  = resize;
exports.zoomToScreen = zoomToScreen;
