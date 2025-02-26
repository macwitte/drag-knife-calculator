const THREE = require('three')
const paper = require('paper');
const fs = require('fs');
const {GLTFLoader}  = require('../../three/examples/js/loaders/GLTFLoader')
const {Point} = require('./data')

class PointUtils {

    static toRadians(degrees) {
        return degrees * Math.PI / 180;
    }

	static toDegrees(radians) {
        return radians * 180 / Math.PI ;
    }

	static rotate(alpha, center, point){
		let alphaRad = PointUtils.toRadians(alpha);
		let newX = center.x + Math.cos(alphaRad) * (point.x - center.x) - Math.sin(alphaRad) * (point.y - center.y);
		let newY = center.y + Math.sin(alphaRad) * (point.x - center.x) + Math.cos(alphaRad) * (point.y - center.y);
		let newPoint = new paper.Point(newX, newY);
		return newPoint;
	}
	
	static rotateEuler(euler, center, point){
		let result = PointUtils.rotateX(euler.x, center, point);
			result = PointUtils.rotateY(euler.y, center, result);
			result = PointUtils.rotateZ(euler.z, center, result);
		return result;
	}

	static rotateEulerInverse(euler, center, point){
		let result = PointUtils.rotateZ(-euler.x, center, point);
			result = PointUtils.rotateY(-euler.y, center, result);
			result = PointUtils.rotateX(-euler.z, center, result);
		return result;
	}
	
	static rotateX(alpha, center, point){
		let alphaRad = PointUtils.toRadians(alpha);
		let newY = center.y + Math.cos(alphaRad) * (point.y - center.y) - Math.sin(alphaRad) * (point.z - center.z);
		let newZ = center.z + Math.sin(alphaRad) * (point.y - center.y) + Math.cos(alphaRad) * (point.z - center.z);
		let newPoint = new THREE.Vector3(point.x, PointUtils.round(newY), PointUtils.round(newZ));
		return newPoint;
	}
	
	static rotateY(alpha, center, point){
		let alphaRad = PointUtils.toRadians(alpha);
		let newZ = center.z + Math.cos(alphaRad) * (point.z - center.z) - Math.sin(alphaRad) * (point.x - center.x);
		let newX = center.x + Math.sin(alphaRad) * (point.z - center.z) + Math.cos(alphaRad) * (point.x - center.x);
		let newPoint = new THREE.Vector3(PointUtils.round(newX), point.y, PointUtils.round(newZ));
		return newPoint;
	}
	
	static rotateZ(alpha, center, point){
		let alphaRad = PointUtils.toRadians(alpha);
		let newX = center.x + Math.cos(alphaRad) * (point.x - center.x) - Math.sin(alphaRad) * (point.y - center.y);
		let newY = center.y + Math.sin(alphaRad) * (point.x - center.x) + Math.cos(alphaRad) * (point.y - center.y);
		let newPoint = new THREE.Vector3(PointUtils.round(newX), PointUtils.round(newY), point.z);
		return newPoint;
	}

	static round(d){
		return Math.round(d*1000000)/1000000;
	}


}

class AssetUtils {

	static  p_loadAssets = function(dataModel){
  
		let viewModelAssets = dataModel.getModel().viewModel.assets;
		let assetCache = dataModel.getAssetCache();
		
		let assetLoaderPromises = [];
		let assetGroup = new THREE.Group();

		if(viewModelAssets!==null && viewModelAssets!==undefined) {
		  viewModelAssets.forEach(function(viewModelAsset, index) {
		    assetLoaderPromises.push(AssetUtils.p_loadAsset(viewModelAsset, assetGroup, assetCache));
		  });
		}
	  
		let resultPromise = new Promise(function(resolve, reject){
		  Promise.all(assetLoaderPromises).then((results)=>{
			resolve(assetGroup);
		  });
		});
	  
		return resultPromise;
	  }
	  
	  static p_loadAsset = function(viewModelAsset, parentGroup, assetCache){
		var promiseLoadAsset  = new Promise(function(resolve,reject){
		  if(assetCache[viewModelAsset.path]){
			let assetGroup_ = assetCache[viewModelAsset.path];
			Utils.applyTransform(viewModelAsset, assetGroup_);
			parentGroup.add( assetGroup_ );
			resolve(assetGroup_);
		  }else {
			const loader = new GLTFLoader();
			loader.load(
				viewModelAsset.path,
				function ( gltf ) {
				let assetGroup_ = gltf.scene;
				assetGroup_.traverse( function( node ) {
					if ( node.isMesh ) { 
					node.castShadow = true; 
					node.receiveShadow = true;
					}
				} );
				Utils.applyTransform(viewModelAsset, assetGroup_);
				assetCache[viewModelAsset.path] = assetGroup_;
				parentGroup.add( assetGroup_ );
				resolve(assetGroup_);
				},
				function ( xhr ) {
				// console.log( ( xhr.loaded ) + ' loaded' );
				},
				function ( error ) {
				console.log( 'An error happened' );
				}
			);
		  }
		});
		return promiseLoadAsset;
	  }
}

class Utils {

	static getFilename = function(fullPath){
		let filename = fullPath.substring(fullPath.replaceAll('\\','/').lastIndexOf('/')+1);
		return filename;
	}

	static generateTexture = function() {

		const canvas = document.createElement( 'canvas' );
		canvas.width = 2;
		canvas.height = 2;

		const context = canvas.getContext( '2d' );
		context.fillStyle = 'white';
		context.fillRect( 0, 1, 2, 1 );

		return canvas;

	}


	static loadMeshFromPaperPath = function(paperPath, materialThickness, centerZ, texture, color, opacity, normalMap, roughnessMap){
		var paths;
		if (paperPath.children) {
			paths = paperPath.children;
		} else {
			if (!paperPath.clockwise) {
				paperPath.reverse();
			}
			paths = [paperPath];
		}
		var solidsHolesMap = Utils.getsolidsHolesMap(paths);
		var geometry = Utils.getExtrusionGeometry(solidsHolesMap, materialThickness, 24);
		
	
		// TODO const alphaMapTexture = new THREE.CanvasTexture( Utils.generateTexture() );
		// alphaMapTexture.magFilter = THREE.NearestFilter;
		// alphaMapTexture.wrapT = THREE.RepeatWrapping;
		// alphaMapTexture.wrapS = THREE.RepeatWrapping;
		// alphaMapTexture.repeat.set( 1, 3.5 );
		// 	material.alphaMap= alphaMapTexture;
		// 	material.envMap= hdrEquirect;
		// 	material.envMapIntensity= params.envMapIntensity;
		// 	material.transmission= 1.0;
		// 	material.side= THREE.DoubleSide;
		//  see: https://threejs.org/examples/#webgl_materials_physical_transmission

		let material = new THREE.MeshPhysicalMaterial(  {side: THREE.FrontSide, wireframe: false} );
		material.opacity = opacity;
		material.transparent = true;
		material.reflectivity = 0.5;
		material.specularIntensity = 0.5;
		material.specularColor = new THREE.Color("#FFFFFF");

		if(texture){
			material.map = texture;
		}
		if(normalMap){
			material.normalMap = normalMap;
		}
		if(roughnessMap){
			material.roughnessMap = roughnessMap;
		}
		if(color){
			material.color = new THREE.Color(color);
		} else {
			material.color = new THREE.Color("#ffffff");
		}
		var mesh = new THREE.Mesh(geometry, material);
		if(centerZ){
			mesh.position.z -= materialThickness/2;
		}
		mesh.receiveShadow = true;
		mesh.castShadow = true;
		mesh.geometry.computeBoundingBox();
		return mesh;
	}


	static  p_loadTextures = function(dataModel){

		let textureCache = dataModel.getTextureCache();

		let textureLoaderPromises = [];
		dataModel.getModel().viewModel.elements.forEach(function(element, index){
		  var textureName = element.texture;
		  if(textureCache[textureName]===undefined){
			textureCache[textureName] = null;
			let dirPath = __dirname + '\\..\\..\\..\\assets\\textures\\'+textureName;
			if(fs.existsSync(dirPath)){
			  if(fs.lstatSync(dirPath).isDirectory()){
	  
				if(fs.existsSync(dirPath+"\\albedo.jpg")){
				  var promiseLoadTexture  = new Promise(function(resolve,reject){
					const loader = new THREE.TextureLoader();
					loader.load( dirPath +'/albedo.jpg', 
					  function( texture ) {
						texture.repeat.x = 0.01;
						texture.repeat.y = 0.01;
						texture.wrapS = THREE.RepeatWrapping;
						texture.wrapT = THREE.RepeatWrapping;
						textureCache[textureName] = texture;
						resolve(texture);
					  }
					);
				  });
				  textureLoaderPromises.push(promiseLoadTexture);
				}
				if(fs.existsSync(dirPath+"\\normals.jpg")){
				  var promiseLoadTextureNormalMap  = new Promise(function(resolve,reject){
					const loader = new THREE.TextureLoader();
					loader.load( dirPath+'/normals.jpg', 
					  function( texture ) {
						texture.repeat.x = 0.01;
						texture.repeat.y = 0.01;
						texture.wrapS = THREE.RepeatWrapping;
						texture.wrapT = THREE.RepeatWrapping;
						textureCache["#normals#" + textureName] = texture;
						resolve(texture);
					  }
					);
				  });
				  textureLoaderPromises.push(promiseLoadTextureNormalMap);
				}
				if(fs.existsSync(dirPath+"\\roughness.jpg")){
				  var promiseLoadTextureRoughnessMap  = new Promise(function(resolve,reject){
					const loader = new THREE.TextureLoader();
					loader.load( dirPath +'/roughness.jpg', 
					  function( texture ) {
						texture.repeat.x = 0.01;
						texture.repeat.y = 0.01;
						texture.wrapS = THREE.RepeatWrapping;
						texture.wrapT = THREE.RepeatWrapping;
						textureCache["#roughness#" + textureName] = texture;
						resolve(texture);
					  }
					);
				  });
				  textureLoaderPromises.push(promiseLoadTextureRoughnessMap);
				}
			  } else {
				var promiseLoadTexture  = new Promise(function(resolve,reject){
				  const loader = new THREE.TextureLoader();
				  loader.load( dirPath, 
					function( texture ) {
					  texture.repeat.x = 0.01;
					  texture.repeat.y = 0.01;
					  texture.wrapS = THREE.RepeatWrapping;
					  texture.wrapT = THREE.RepeatWrapping;
					  textureCache[textureName] = texture;
					  resolve(texture);
					}
				  );
				});
				textureLoaderPromises.push(promiseLoadTexture);
			  }
			}
		  }
		});
	  
		let resultPromise = new Promise(function(resolve, reject){
		  Promise.all(textureLoaderPromises).then((results)=>{
			resolve(textureCache);
		  });
		});
	  
		return resultPromise;
	  }

	  static applyTransform = function(viewModelElement, group){
			Utils.applyTranslation(viewModelElement, group);
			Utils.applyRotation(viewModelElement, group);
	  }

	  static applyTranslation = function(viewModelElement, group){
		let translation = viewModelElement.position3D;
		if(translation) {
			group.position.x = translation.x;
			group.position.y = translation.y;
			group.position.z = translation.z;
		}
	  }

	  static applyRotation = function(viewModelElement, group){
		let rotation = viewModelElement.rotation3D;
		if(rotation) {
		  let rdx = PointUtils.toRadians(rotation.x);
		  let rdy = PointUtils.toRadians(rotation.y);
		  let rdz = PointUtils.toRadians(rotation.z);
		  let euler = new THREE.Euler(rdx, rdy, rdz, "XYZ");
		  group.setRotationFromEuler(euler);
		}
	  }

	static convertSVGToText = function(svgData){
	//get svg source.
	var serializer = new XMLSerializer();
	var source = serializer.serializeToString(svgData);
	
	//add name spaces.
	if(!source.match(/^<svg[^>]+xmlns="http\:\/\/www\.w3\.org\/2000\/svg"/)){
		source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
	}
	if(!source.match(/^<svg[^>]+"http\:\/\/www\.w3\.org\/1999\/xlink"/)){
		source = source.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
	}
	
	//add xml declaration
	source = '<?xml version="1.0" standalone="no"?>\r\n' + source;
	return source;
	}

	static isString = function(input) {  
	return typeof input === 'string' && Object.prototype.toString.call(input) === '[object String]';
	}

	static loadPathFromSVG = function(data){		  
	
		if(Utils.isString(data)){
			if(data.toLowerCase().includes("</svg>")){
				paper.project.clear();
				let svgObject = paper.project.importSVG(data);
				return Utils.loadPathFromSVG(svgObject);
			} else 
			if(data.toLowerCase().endsWith(".svg")){
				data = data.replace("\\","/");
				data = data.replace("//","/");
				if(fs.existsSync(data)){
					let objectDataStr = fs.readFileSync(data, {encoding:'utf-8', flag:'r'});
					paper.project.clear();
					let svgObject = paper.project.importSVG(objectDataStr);
					return Utils.loadPathFromSVG(svgObject);
				}
			} else {
				data = data.trim();
				data = data.replace("Z", "z");
				let elementPaths = data.split("z");
				
				sideElement  = new paper.Path(elementPaths[0]);
				sideElement.closed = true;
				let translation  = sideElement.firstSegment.point;
				if(elementPaths.length>=2){
					for(let idx = 1; idx<elementPaths.length; idx++){
						let strPath = elementPaths[idx];
						strPath = strPath.trim();
						if(strPath===""){
							continue;
						}
						let path  = new paper.Path(strPath);
						path.closed = true;
						if(strPath.startsWith("m")){
							path = path.translate(translation);
						}
						translation = path.firstSegment.point;
						sideElement = sideElement.subtract(path);
					}
				}
				return sideElement;
			}
		} else 
		if(data instanceof paper.Group) {
			if(data.children!==null && data.children!==undefined && data.children.length>0){
				for(let cdx=0;cdx<data.children.length;cdx++){
					let child = data.children[cdx];
					if(child instanceof paper.Group){
						return Utils.uniteOne(child);//unite everything below first group
					}
				}
			} 
			
		}
		return null;
	
	}

	static getCrossingPoint = function(element, positionY, fromRight){		  
		let minX = element.bounds.left-10;
		let maxX = element.bounds.right+10;
		let line = new paper.Path.Line(new paper.Point(minX, positionY), new paper.Point(maxX, positionY));
		let curveLocationArray = line.getCrossings(element);
		if(curveLocationArray.length==0){
			return null;
		}
		let leftCurveLocation = curveLocationArray[0];
		let rightCurveLocation = curveLocationArray[curveLocationArray.length-1];
		if(fromRight){
			if(rightCurveLocation!=null){
				return rightCurveLocation.point;
			} else {
				return null;
			}
		} else {
			if(leftCurveLocation!=null){
				return leftCurveLocation.point;
			} else {
				return null;
			}
		}
	}

	static getCrossingPointForLine = function(element, line, fromStart){		  
		let curveLocationArray = line.getCrossings(element);
		if(curveLocationArray.length==0){
			return null;
		}
		let firstCurveLocation = curveLocationArray[0];
		let lastCurveLocation = curveLocationArray[curveLocationArray.length-1];
		if(fromStart){
			if(firstCurveLocation!=null){
				return firstCurveLocation.point;
			} else {
				return null;
			}
		} else {
			if(lastCurveLocation!=null){
				return lastCurveLocation.point;
			} else {
				return null;
			}
		}
	}

	// methods to transfer data from paperjs to threejs
	static getsolidsHolesMap = function (paths) {
		var solids = [];
		var holes = [];
		var solidsHolesMap = {};
		var usedHolesMap = {};
		var allPaths = paths;
		allPaths.sort(function (a, b) { return Math.abs(b.area) - Math.abs(a.area) });
		//console.log(allPaths)
		allPaths.forEach(function (path) {
			// console.log(path.clockwise, path.area);
			if (path.clockwise) solids.push(path);
			else holes.push(path);
		})
		// console.log(solids, holes)
		// find solid and holes set
		solids.forEach(function (path) {
			solidsHolesMap[path.id] = {
				solids: path,
				holes: []
			};
			for (var i = 0; i < holes.length; ++i) {
				if (path.bounds.contains(holes[i].bounds) && !usedHolesMap[holes[i].id]) {
					solidsHolesMap[path.id].holes.push(holes[i]);
					usedHolesMap[holes[i].id] = true;
				}
			}
		});
		return solidsHolesMap;
	}

	static getExtrusionGeometry = function (solidsHolesMapData, thickness, curveSegments) {
		var shapes = [];
		var thickness = thickness || 10;
		var curveSegments = curveSegments || 10;
		var getBezierPath = function (segments) {
			var bezierPath = new THREE.Shape();
			for (let i = 0; i < segments.length; ++i) {
				var curr = segments[i];
				var next = segments[(i + 1) % segments.length];
				var p = [];
				p[0] = new THREE.Vector2(curr.point.x, curr.point.y);
				p[1] = new THREE.Vector2(curr.handleOut.x + curr.point.x, curr.handleOut.y + curr.point.y);
				p[2] = new THREE.Vector2(next.handleIn.x + next.point.x, next.handleIn.y + next.point.y);
				p[3] = new THREE.Vector2(next.point.x,             next.point.y);
				if (i == 0) {
					bezierPath.moveTo(p[0].x, p[0].y);
				}
				bezierPath.bezierCurveTo(
					p[1].x, p[1].y,
					p[2].x, p[2].y,
					p[3].x, p[3].y);
			}

			bezierPath.closePath();
			return bezierPath;
		}
		for (let id in solidsHolesMapData) {
			var shape = solidsHolesMapData[id];
			var solidSegments = shape.solids.segments;
			var solidShape = getBezierPath(solidSegments);
			var holes = shape.holes;
			var holePaths = [];
			for (var i = 0; i < holes.length; ++i) {
				var holeSegments = holes[i].segments;
				var holePath = getBezierPath(holeSegments);
				holePaths.push(holePath);
			}
			solidShape.holes = holePaths;
			shapes.push(solidShape);
		}
		var settings = {
			depth: thickness,
			curveSegments: curveSegments,
			bevelEnabled: false,
			steps: 1
		};

		var geometry = new THREE.ExtrudeGeometry(shapes, settings);
		return geometry;
	}

	static createRingElement = function(
		elementMaterialThickness,
		r, //radius of outer circle
		k, //depth of cleft
		b, //bridge length between outer cleft and small box
		boxLength, //length of small box
		w, //width (outer - inner circle)
		count,
		cutInner,
		innerGap,
		topRingInnerCircleRadius,
	    topRingMiddleInnerRadius,
	    topRingInnerSideRadiusLeft,
		topRingInnerSideRadiusRight,
	    topRingCableGapWidth,
	    topRingCountHoles,
	    topRingGapDegree
		) {  

		if(innerGap===undefined || innerGap===null){
			innerGap = false;
		}
		if(cutInner===undefined || cutInner===null){
			cutInner = false;
		}
		let rInner  = r-w;
		let rOuter = r;

		let topRingMiddleCircleRadius = rInner;

		let outerCircle  = new paper.Path.Circle(new paper.Point(0.0,0.0),rOuter);

		if(cutInner){
			let innerCircle  = new paper.Path.Circle(new paper.Point(0.0, 0.0), rInner);
			outerCircle = outerCircle.subtract(innerCircle);
		}

		let gap_from = null;
		let gap_to   = null;
		let s_from = null;
		let s_to   = null;

		if(innerGap){
			gap_from = new paper.Point(-(elementMaterialThickness/2.0),  Math.sqrt(rInner*rInner - elementMaterialThickness*elementMaterialThickness/4.0) - 1);
			gap_to   = new paper.Point(gap_from.x + elementMaterialThickness, rInner + k);
			
			s_from = new paper.Point(-(elementMaterialThickness/2.0),  gap_to.y + b);
			s_to   = new paper.Point(s_from.x + elementMaterialThickness, s_from.y + boxLength);
			
		} else {
			gap_from = new paper.Point(-(elementMaterialThickness/2.0),  Math.sqrt(rOuter*rOuter - elementMaterialThickness*elementMaterialThickness/4.0) + 1);
			gap_to   = new paper.Point(gap_from.x + elementMaterialThickness, rOuter - k);
			
			s_from = new paper.Point(-(elementMaterialThickness/2.0), gap_to.y - b);
			s_to   = new paper.Point(s_from.x + elementMaterialThickness, s_from.y - boxLength);
		}

		for(var idx = 0; idx<count; idx++) {
			let alpha = (360.0/count) * idx;
			//gaps 
			let gap_box = new paper.Path.Rectangle(gap_from, gap_to);
			gap_box.rotate(alpha, new paper.Point(0.0, 0.0));
			outerCircle = outerCircle.subtract(gap_box);
			
			//small boxes
			if(boxLength>=0.0){
				let s_box = new paper.Path.Rectangle(s_from, s_to);
				s_box.rotate(alpha, new paper.Point(0.0, 0.0));
				outerCircle = outerCircle.subtract(s_box);
			}
		}

		if(!cutInner){
			topRingCableGapWidth = Math.min(topRingCableGapWidth, topRingInnerCircleRadius*2.0);

			let pMiddleCircleCenterTop = new paper.Point(0.0, topRingMiddleCircleRadius);
			let pMiddleCircleLeftTop = PointUtils.rotate(-topRingGapDegree,new paper.Point(0.0, 0.0), pMiddleCircleCenterTop);
			let pMiddleCircleRightTop = PointUtils.rotate(topRingGapDegree,new paper.Point(0.0, 0.0), pMiddleCircleCenterTop);
			let pMiddleInnerCenterTop = new paper.Point(0.0, topRingMiddleInnerRadius);
			let pMiddleInnerCenterLeftGap = PointUtils.rotate(-topRingGapDegree,new paper.Point(0.0, 0.0), pMiddleInnerCenterTop);
			let pMiddleInnerCenterRightGap = PointUtils.rotate(topRingGapDegree,new paper.Point(0.0, 0.0), pMiddleInnerCenterTop);


			let hole = new paper.Path();

			let fromTop    = new paper.Point(pMiddleCircleLeftTop.x,pMiddleCircleLeftTop.y);
			let throughTop = new paper.Point(pMiddleCircleCenterTop.x,pMiddleCircleCenterTop.y);
			let toTop      = new paper.Point(pMiddleCircleRightTop.x,pMiddleCircleRightTop.y);

			let hTop = new paper.Path.Arc(fromTop,throughTop,toTop);
			hole.addSegments(hTop.segments);
			
			if(topRingInnerSideRadiusRight!==0.0){
				let fromRight     = new paper.Point(pMiddleCircleRightTop.x,pMiddleCircleRightTop.y);
				let throughRight  = new paper.Point(topRingInnerSideRadiusRight + pMiddleCircleRightTop.x - (pMiddleCircleRightTop.x - pMiddleInnerCenterRightGap.x)/2, pMiddleCircleRightTop.y - (pMiddleCircleRightTop.y - pMiddleInnerCenterRightGap.y)/2);
				let toRight       = new paper.Point(pMiddleInnerCenterRightGap.x,pMiddleInnerCenterRightGap.y);
				let hRight = new paper.Path.Arc(fromRight,throughRight,toRight);
				hole.addSegments(hRight.segments);
			}
			
			let fromBottom    = new paper.Point(pMiddleInnerCenterRightGap.x,pMiddleInnerCenterRightGap.y);
			let throughBottom = new paper.Point(pMiddleInnerCenterTop.x,pMiddleInnerCenterTop.y);
			let toBottom      = new paper.Point(pMiddleInnerCenterLeftGap.x,pMiddleInnerCenterLeftGap.y);

			let hBottom = new paper.Path.Arc(fromBottom,throughBottom,toBottom);
			hole.addSegments(hBottom.segments);
			
			if(topRingInnerSideRadiusLeft!==0.0){
				let fromLeft     = new paper.Point(pMiddleInnerCenterLeftGap.x,pMiddleInnerCenterLeftGap.y);
				let throughLeft  = new paper.Point(-topRingInnerSideRadiusLeft + pMiddleCircleLeftTop.x - (pMiddleCircleLeftTop.x - pMiddleInnerCenterLeftGap.x)/2, pMiddleCircleLeftTop.y - (pMiddleCircleLeftTop.y - pMiddleInnerCenterLeftGap.y)/2);
				let toLeft       = new paper.Point(pMiddleCircleLeftTop.x,pMiddleCircleLeftTop.y);
				let hLeft = new paper.Path.Arc(fromLeft,throughLeft,toLeft);
				hole.addSegments(hLeft.segments);
			}
			hole.closed=true;

			for(var cdx=0;cdx<topRingCountHoles;cdx++){
				let alpha = cdx * 360/topRingCountHoles;
				let hole1 = hole.clone().rotate(alpha, new paper.Point(0,0));
				outerCircle = outerCircle.subtract(hole1);
			}

			if(topRingInnerCircleRadius>0.0){
				let innerCircle = new paper.Path.Circle(new paper.Point(0,0), topRingInnerCircleRadius);
				outerCircle = outerCircle.subtract(innerCircle);
				if(topRingCableGapWidth>0.0){
					let cableGapPath = new paper.Path.Rectangle(new paper.Point(-topRingCableGapWidth/2.0,0), new paper.Point(topRingCableGapWidth/2.0,topRingMiddleInnerRadius));
					outerCircle = outerCircle.subtract(cableGapPath);
				}
			}
		}

		return outerCircle;
	}

	static createGap = function(	p_gap_center, // the center point of the side, where the gap is closed.
		elementBoxLength, //length of small box .. <=0 means box will be omitted
		gapHeight, //gap Height
		b, //bridge length between outer cleft and small box,
		bobbleHeight, // height of small bobble
		isLeftOpen, // true: gap is open to the left side. false: gap is open to the right side
		maxWidth//the max width of the material for this gap 
	){
		if(maxWidth==null || maxWidth==undefined){
			maxWidth = 100000;
		}

		let p_gap_bottom_left  = new paper.Point(p_gap_center.x, 	        p_gap_center.y-(gapHeight/2));
		let p_gap_top_left 	   = new paper.Point(p_gap_center.x,	        p_gap_center.y+(gapHeight/2));
		let p_gap_bottom_right = new paper.Point(p_gap_center.x + maxWidth, p_gap_center.y-(gapHeight/2));
		let p_gap_top_right    = new paper.Point(p_gap_center.x + maxWidth, p_gap_center.y+(gapHeight/2));

		if(isLeftOpen){
			p_gap_bottom_left.x  = p_gap_center.x - maxWidth;
			p_gap_top_left.x     = p_gap_center.x - maxWidth;
			p_gap_bottom_right.x = p_gap_center.x;
			p_gap_top_right.x    = p_gap_center.x;
		}

		let path = new paper.Path();
		path.add(p_gap_bottom_left);
		path.add(p_gap_top_left);
		path.add(p_gap_top_right);
		path.add(p_gap_bottom_right);

		if(bobbleHeight>=0.0){
			if(isLeftOpen){
				let arcBobble = new paper.Path.Arc(
					new paper.Point(p_gap_bottom_right.x-b, p_gap_bottom_right.y),
					new paper.Point(p_gap_bottom_right.x-b-elementBoxLength/2.0,p_gap_bottom_right.y+bobbleHeight),
					new paper.Point(p_gap_bottom_right.x-b-elementBoxLength, p_gap_bottom_right.y));
				path.addSegments(arcBobble.segments);

			} else {
				let arcBobble = new paper.Path.Arc(
					new paper.Point(p_gap_bottom_left.x+b+elementBoxLength,    p_gap_bottom_left.y),
					new paper.Point(p_gap_bottom_left.x+b+elementBoxLength/2.0,p_gap_bottom_left.y+bobbleHeight),
					new paper.Point(p_gap_bottom_left.x+b,              p_gap_bottom_left.y));
					path.addSegments(arcBobble.segments);
			}
		}
		path.add(p_gap_bottom_left);
		path.closed = true;

		return path;
	}

	static createGap3 = function(	p_gap_center, // the center point of the side, where the gap is closed.
		elementBoxLength, //length of small box .. <=0 means box will be omitted
		gapHeight, //gap Height
		b, //bridge length between outer cleft and small box,
		bobbleHeight, // height of small bobble
		isLeftOpen, // true: gap is open to the left side. false: gap is open to the right side
		maxWidth//the max width of the material for this gap 
	){
		if(maxWidth==null || maxWidth==undefined){
			maxWidth = 100000;
		}

		let p_gap_bottom_left  = new paper.Point(p_gap_center.x, 	        p_gap_center.y-(gapHeight/2));
		let p_gap_top_left 	   = new paper.Point(p_gap_center.x,	        p_gap_center.y+(gapHeight/2));
		let p_gap_bottom_right = new paper.Point(p_gap_center.x + maxWidth, p_gap_center.y-(gapHeight/2));
		let p_gap_top_right    = new paper.Point(p_gap_center.x + maxWidth, p_gap_center.y+(gapHeight/2));

		if(isLeftOpen){
			p_gap_bottom_left.x  = p_gap_center.x - maxWidth;
			p_gap_top_left.x     = p_gap_center.x - maxWidth;
			p_gap_bottom_right.x = p_gap_center.x;
			p_gap_top_right.x    = p_gap_center.x;
		}

		let gap = new paper.Path();
		gap.add(p_gap_bottom_left);
		gap.add(p_gap_top_left);
		gap.add(p_gap_top_right);
		gap.add(p_gap_bottom_right);
		gap.add(p_gap_bottom_left);
		gap.closed = true;

		let path = null;

		if(bobbleHeight>=0.0){
			let smallBoxPos = null;
			if(isLeftOpen){
				smallBoxPos = new paper.Point(p_gap_center.x + b, p_gap_center.y - (gapHeight/2) );
			} else {
				smallBoxPos = new paper.Point(p_gap_center.x - b - elementBoxLength, p_gap_center.y - (gapHeight/2));
			}
	
			let smallBox = new paper.Path.Rectangle(smallBoxPos, new paper.Size(elementBoxLength, gapHeight));
	
			path = new paper.CompoundPath();
			path.addChild(gap);
			path.addChild(smallBox);
		} else {
			path = gap;
		}

		return path;
	}

	static calculateIntersectionGaps = function(viewModel){
		let elements = viewModel.elements;
		if(!elements || elements.length==0){
			return;
		}

		//intersect each element wich each other element
		for(let idx=0;idx<elements.length-1;idx++) {
			let elementA = elements[idx];
			for(let idy=idx+1;idy<elements.length;idy++) {
				let elementB = elements[idy];
				//TODO check for intersection
				Utils.calculateGaps(elementA, elementB);				
			}
		}
	}

	static calculateGaps = function(elementA, elementB){
		let pos_A = elementA.position3D;
		let rot_A = elementA.rotation3D;
		let width_A = elementA.materialThickness;

		let pos_B = elementB.position3D;
		let rot_B = elementB.rotation3D;
		let width_B = elementB.materialThickness;

		let plane_A = Utils.calculatePlane(pos_A, rot_A);
		let plane_B = Utils.calculatePlane(pos_B, rot_B);
		//p,u,v

		let ortho_A = Utils.calculateOrthogonalVector(plane_A);
		let ortho_B = Utils.calculateOrthogonalVector(plane_B);
		//vector3

		let width_A_Half = width_A/2;
		let width_B_Half = width_B/2;

		let translate_A_Sub = Utils.scalarProduct(ortho_A, -width_A_Half);
		let translate_A_Add = Utils.scalarProduct(ortho_A, +width_A_Half);
		let translate_B_Sub = Utils.scalarProduct(ortho_B, -width_B_Half);
		let translate_B_Add = Utils.scalarProduct(ortho_B, +width_B_Half);

		let plane_A1 = Utils.calculateTranslatedPlane(plane_A, translate_A_Add);
		let plane_A2 = Utils.calculateTranslatedPlane(plane_A, translate_A_Sub);
		let plane_B1 = Utils.calculateTranslatedPlane(plane_B, translate_B_Add);
		let plane_B2 = Utils.calculateTranslatedPlane(plane_B, translate_B_Sub);
		//p,u,v
		
		let straight_A1B1 = Utils.calculatePlaneIntersection(plane_A1, plane_B1);
		let straight_A1B2 = Utils.calculatePlaneIntersection(plane_A1, plane_B2);
		let straight_A2B1 = Utils.calculatePlaneIntersection(plane_A2, plane_B1);
		let straight_A2B2 = Utils.calculatePlaneIntersection(plane_A2, plane_B2);
		//p,u

		//move all lines to center of plane A and B
		let straight_A1 = Utils.calculateTranslatedStraight(straight_A1B1, translate_A_Sub);
		let straight_A2 = Utils.calculateTranslatedStraight(straight_A1B2, translate_A_Sub);
		let straight_A3 = Utils.calculateTranslatedStraight(straight_A2B1, translate_A_Add);
		let straight_A4 = Utils.calculateTranslatedStraight(straight_A2B2, translate_A_Add);

		let straight_B1 = Utils.calculateTranslatedStraight(straight_A1B1, translate_B_Sub);
		let straight_B2 = Utils.calculateTranslatedStraight(straight_A1B2, translate_B_Add);
		let straight_B3 = Utils.calculateTranslatedStraight(straight_A2B1, translate_B_Sub);
		let straight_B4 = Utils.calculateTranslatedStraight(straight_A2B2, translate_B_Add);

		let straights_A = Utils.calculateBoundaryLinesOnPlane(plane_A, ortho_A, straight_A1, straight_A2, straight_A3, straight_A4);
		let straights_B = Utils.calculateBoundaryLinesOnPlane(plane_B, ortho_B, straight_B1, straight_B2, straight_B3, straight_B4);
		//straight_1, straight_2

		let straight2D_A1 = Utils.transform3DTo2D(pos_A, rot_A, straights_A.straight_1);
		let straight2D_A2 = Utils.transform3DTo2D(pos_A, rot_A, straights_A.straight_2);

		let straight2D_B1 = Utils.transform3DTo2D(pos_B, rot_B, straights_B.straight_1);
		let straight2D_B2 = Utils.transform3DTo2D(pos_B, rot_B, straights_B.straight_2);

		//rotation degree
		let rotationDegree_A = Utils.calculateRotationDegree2D(straight2D_A1);
		let rotationDegree_B = Utils.calculateRotationDegree2D(straight2D_B1);


		let path_A = elementA.referenceElement.path;
		let path_B = elementB.referenceElement.path;

		let line_A1 = Utils.convertStraightToLine(straight2D_A1, path_A.bounds);
		let line_A2 = Utils.convertStraightToLine(straight2D_A2, path_A.bounds);

		let line_B1 = Utils.convertStraightToLine(straight2D_B1, path_B.bounds);
		let line_B2 = Utils.convertStraightToLine(straight2D_B2, path_B.bounds);

		//now calculate intersection points
		let crossingPoint_A1_first = Utils.getCrossingPointForLine(path_A, line_A1, true);
		let crossingPoint_A1_last = Utils.getCrossingPointForLine(path_A, line_A1, false);

		let crossingPoint_A2_first = Utils.getCrossingPointForLine(path_A, line_A2, true);
		let crossingPoint_A2_last = Utils.getCrossingPointForLine(path_A, line_A2, false);

		let crossingPoint_B1_first = Utils.getCrossingPointForLine(path_B, line_B1, true);
		let crossingPoint_B1_last = Utils.getCrossingPointForLine(path_B, line_B1, false);

		let crossingPoint_B2_first = Utils.getCrossingPointForLine(path_B, line_B2, true);
		let crossingPoint_B2_last = Utils.getCrossingPointForLine(path_B, line_B2, false);

		//create rotated rectangle for A
		//Utils.createRotatedRect(crossingPoint_A1_first, crossingPoint_A)



		let max_gap_area_A = new paper.Path();

		max_gap_area_A.add(line_A1.firstSegment.point);
		max_gap_area_A.add(line_A1.lastSegment.point);
		max_gap_area_A.add(line_A2.lastSegment.point);
		max_gap_area_A.add(line_A2.firstSegment.point);
		max_gap_area_A.closed = true;

		let max_gap_area_B = new paper.Path();
		max_gap_area_B.add(line_B1.firstSegment.point);
		max_gap_area_B.add(line_B1.lastSegment.point);
		max_gap_area_B.add(line_B2.lastSegment.point);
		max_gap_area_B.add(line_B2.firstSegment.point);
		max_gap_area_B.closed = true;

		max_gap_area_A = max_gap_area_A.intersect(path_A);
		max_gap_area_B = max_gap_area_B.intersect(path_B);

		let distance_A =  Utils.getDistance(straight2D_A1,straight2D_A2);
		let distance_B =  Utils.getDistance(straight2D_B1,straight2D_B2);
		let gapHeight_A = distance_A;
		let gapHeight_B = distance_B; 
		let elementBoxLength = 5;
		let bridge = 5;
		let bobbleHeight = 0.7;
		let isLeftOpen = true;
		let maxWidth_A = Math.sqrt(path_A.bounds.width*path_A.bounds.width + path_A.bounds.height*path_A.bounds.height);
		let maxWidth_B = Math.sqrt(path_B.bounds.width*path_B.bounds.width + path_B.bounds.height*path_B.bounds.height);
		

		let p_gap_center = new paper.Point(path_A.bounds.left+path_A.bounds.width/2, path_A.bounds.top+path_A.bounds.height/2);

		//how to calculate p_gap_center
		//rotate path_A back around center
		//create intersection points similar to the original way
		//or create intersection points with rotated line objects
		//rotate line by rotationDegree_A 

		let gap_A = Utils.createGap(p_gap_center, elementBoxLength, gapHeight_A, bridge, bobbleHeight, isLeftOpen, maxWidth_A);
		let gap_B = Utils.createGap3(p_gap_center, elementBoxLength, gapHeight_B, bridge, bobbleHeight, !isLeftOpen, maxWidth_B);


		

		gap_A.rotate(rotationDegree_A, p_gap_center);
		path_A = path_A.subtract(gap_A);

		gap_B.rotate(rotationDegree_B, p_gap_center);
		path_B = path_B.subtract(gap_B);


		//path_A = path_A.subtract(max_gap_area_A);
		//path_B = path_B.subtract(max_gap_area_B);

		elementA.referenceElement.path = path_A;
		elementB.referenceElement.path = path_B;

	}

	static createGapInfo = function(element, position, boxLength, materialThickness, b, bobbleHeight, maxWidth, isLeftOpen) {

		let topBorderCrossingPointRight = Utils.getCrossingPointForLine(element, position+materialThickness/2.0 + materialThickness, true);
		let topCrossingPointRight       = Utils.getCrossingPointForLine(element, position+materialThickness/2.0, true);
		let cenCrossingPointRight       = Utils.getCrossingPointForLine(element, position,                       true);
		let botCrossingPointRight       = Utils.getCrossingPointForLine(element, position-materialThickness/2.0, true);
		let botBorderCrossingPointRight = Utils.getCrossingPointForLine(element, position-materialThickness/2.0 - materialThickness, true);

		let topBorderCrossingPointLeft  = Utils.getCrossingPointForLine(element, position+materialThickness/2.0 + materialThickness, false);
		let topCrossingPointLeft        = Utils.getCrossingPointForLine(element, position+materialThickness/2.0, false);
		let cenCrossingPointLeft        = Utils.getCrossingPointForLine(element, position,                       false);
		let botCrossingPointLeft        = Utils.getCrossingPointForLine(element, position-materialThickness/2.0, false);
		let botBorderCrossingPointLeft  = Utils.getCrossingPointForLine(element, position-materialThickness/2.0 - materialThickness, false);
		
		if(cenCrossingPointRight==null || cenCrossingPointLeft==null){
			return null;
		}

		

		let maxLeftX = Math.max(topBorderCrossingPointLeft.x, cenCrossingPointLeft.x, botCrossingPointLeft.x, topCrossingPointLeft.x, botBorderCrossingPointLeft.x);
		let minRightX = Math.min(topBorderCrossingPointRight.x, cenCrossingPointRight.x, botCrossingPointRight.x, topCrossingPointRight.x, botBorderCrossingPointRight.x);

		let min1LeftX = Math.min(cenCrossingPointLeft.x, botCrossingPointLeft.x, topCrossingPointLeft.x);
		let max1RightX = Math.max(cenCrossingPointRight.x, botCrossingPointRight.x, topCrossingPointRight.x );

		let max1LeftX = Math.max(cenCrossingPointLeft.x, botCrossingPointLeft.x, topCrossingPointLeft.x);
		let min1RightX = Math.min(cenCrossingPointRight.x, botCrossingPointRight.x, topCrossingPointRight.x);

		let cenElementWidth = minRightX  - maxLeftX;

		let p_gap_center = new paper.Point(minRightX-(cenElementWidth/2.0),cenCrossingPointRight.y);

		let widthLeft;
		let widthRight;
		if(isLeftOpen){
			widthLeft  = Math.abs(p_gap_center.x - min1LeftX);
			widthRight = Math.abs(p_gap_center.x - min1RightX);	
		} else {
			widthLeft  = Math.abs(p_gap_center.x - max1LeftX);
			widthRight = Math.abs(p_gap_center.x - max1RightX);
		}
		
		let gap = Utils.createGap(p_gap_center,
			boxLength, 
			materialThickness,
			b,
			bobbleHeight,
			isLeftOpen,
			maxWidth);

			if(isLeftOpen){
				return {
					element: gap,
					gapRect:      new paper.Rectangle(new paper.Point(p_gap_center.x-widthLeft,p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthLeft, materialThickness)),
					materialRect: new paper.Rectangle(new paper.Point(p_gap_center.x,          p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthRight,materialThickness))
				}
			} else {
				return {
					element: gap,
					gapRect:       new paper.Rectangle(new paper.Point(p_gap_center.x,          p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthRight,materialThickness)),
					materialRect:  new paper.Rectangle(new paper.Point(p_gap_center.x-widthLeft,p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthLeft,materialThickness))
				}
			}
	}

	static calculateRotationDegree2D = function(straight){
		let x = straight.u.x;
		let y = straight.u.y;
		let alpha = Math.atan2(y,x);
		return PointUtils.toDegrees(alpha);
	}

	static calculateOrthogonalVector = function(plane){
		return new THREE.Vector3().crossVectors(plane.u, plane.v).normalize();
	}

	static scalarProduct = function(vector3, scalar){
		return vector3.clone().multiplyScalar(scalar);
	}

	static calculateTranslatedPlane = function(plane, translate){
		return {
			p:plane.p.clone().add(translate),
			u:plane.u.clone(),
			v:plane.v.clone()
		}
		//p,u,v
	}

	static calculateTranslatedStraight = function(straight, translate){
		return {
			p:straight.p.clone().add(translate),
			u:straight.u.clone()
		}
		//p,u
	}

	static calculateBoundaryLinesOnPlane = function(plane, ortho, straight1, straight2, straight3, straight4){
		
		let s_arr = [straight1, straight2, straight3, straight4];
		let d = 0;
		let res = {straight_1:null, straight_2:null};
		for(let idx=0; idx<s_arr.length-1;idx++){
			let s1 = s_arr[idx];
			for(let idy=idx+1; idy<s_arr.length;idy++){
				let s2 = s_arr[idy];
				let ds = Utils.getDistance(s1,s2);
				if(ds>d){
					d = ds;
					res.straight_1 = s1;
					res.straight_2 = s2;
				}		
			}	
		}
		return res; //straight_1, straight_2
	}

	//must be parallel lines
	static getDistance = function(straight1,straight2){
		let p1 = straight1.p;
		let p2 = straight2.p;
		let u1 = straight1.u.normalize();
		let u2 = straight2.u; //must be parallel lines
		
		let deltap = p2.clone().sub(p1);
		
		let d = Math.sqrt(Math.pow(deltap.length(),2) - Math.pow(deltap.dot(u1),2));
		return PointUtils.round(d);
	}

	static calculatePlane = function(translation3D, rotation3D){
        let res = {
			p:new THREE.Vector3(0,0,0),
			u:new THREE.Vector3(1,0,0),
			v:new THREE.Vector3(0,1,0)
		}
		
	
		let rdx = PointUtils.toRadians(rotation3D.x);
		let rdy = PointUtils.toRadians(rotation3D.y);
		let rdz = PointUtils.toRadians(rotation3D.z);

		let euler = new THREE.Euler(rdx, rdy, rdz, "XYZ");
		res.u.applyEuler(euler);
		res.v.applyEuler(euler);

		res.p.add(translation3D);

	    //p,u,v
        return res; 
	}

	static transform3DTo2D = function(translation3D, rotation3D, straight){
		
		let p = straight.p.clone();
		let u = straight.u.clone().normalize();

		let rdx = PointUtils.toRadians(rotation3D.x);
		let rdy = PointUtils.toRadians(rotation3D.y);
		let rdz = PointUtils.toRadians(rotation3D.z);

		p.sub(translation3D);

		let euler = new THREE.Euler(-rdx, -rdy, -rdz, "ZYX");
		p.applyEuler(euler);
		u.applyEuler(euler);

		
		
		let res = {
			p:new THREE.Vector3(p.x, p.y, 0.0),
			u:new THREE.Vector3(u.x, u.y, 0.0)
		}
		//p,u 
		return res;
	}

	
	static convertStraightToLine = function(straight, bounds){

		let bound = new paper.Rectangle(bounds.left-bounds.width, bounds.top-bounds.height, bounds.width*3, bounds.height*3);

		let right = bound.right;
		let left  = bound.left;
		let top   = bound.top;
		let bot   = bound.bottom;
		
		let p_from = null;
		let p_to   = null;
	
		let p1 = Utils.calculateStraightIntersection(straight, {p:new THREE.Vector3(left,top,0), u:new THREE.Vector3(1,0,0)});
		let p2 = Utils.calculateStraightIntersection(straight, {p:new THREE.Vector3(left,top,0), u:new THREE.Vector3(0,1,0)});
		let p3 = Utils.calculateStraightIntersection(straight, {p:new THREE.Vector3(right,bot,0),u:new THREE.Vector3(1,0,0)});
		let p4 = Utils.calculateStraightIntersection(straight, {p:new THREE.Vector3(right,bot,0),u:new THREE.Vector3(0,1,0)});

		let p_arr = [p1,p2,p3,p4];

	
		for(let idx=0;idx<p_arr.length;idx++){
			let p = p_arr[idx];
			let p_in = p!=null && Utils.isPointInBounds(p, bound);
			if(p_in){
				if(p_from==null){
					p_from = p;
				} else if(p_to==null){
					p_to = p;
				} else {
					break;
				}
			}
		}

		if(p_from.x>p_to.x){
			let line = new paper.Path.Line(new paper.Point(p_to.x, p_to.y), new paper.Point(p_from.x, p_from.y));
			return line;
		} else {
			let line = new paper.Path.Line(new paper.Point(p_from.x, p_from.y), new paper.Point(p_to.x, p_to.y));
			return line;
		}

	}

	static isPointInBounds = function(p, bounds){
		
		if(p==null){
			return false;
		}

		let x = p.x;
		let y = p.y;
		
		let epsilon = 0.000001;
	

		let right = bounds.right;
		let left  = bounds.left;
		let top   = bounds.top;
		let bot   = bounds.bottom;

		
		return (x-epsilon)<=right 
		    && (x+epsilon)>=left 
			&& (y+epsilon)>=top 
			&& (y-epsilon)<=bot;
	}

	//https://de.wikipedia.org/wiki/Schnittpunkt#Schnittpunkt_zweier_Geraden
	static calculateStraightIntersection = function(straightA, straightB){
		let p1 = straightA.p;
		let n1 = new paper.Point(-straightA.u.y, straightA.u.x) ;
		let a1 = n1.x;
		let b1 = n1.y;
		let c1 = p1.x*n1.x+p1.y*n1.y;
		
		let p2 = straightB.p;
		let n2 = new paper.Point(-straightB.u.y, straightB.u.x) ;
		let a2 = n2.x;
		let b2 = n2.y;
		let c2 = p2.x*n2.x+p2.y*n2.y;
		
		if((a1*b2-a2*b1) == 0.0){
			return null; //parallel
		}

		let xs = (c1*b2-c2*b1)/(a1*b2-a2*b1);
		let ys = (a1*c2-a2*c1)/(a1*b2-a2*b1);
		return new paper.Point(xs,ys);
	}

	//https://de.wikipedia.org/wiki/Schnittgerade#:~:text=Als%20Schnittgerade%20bezeichnet%20man%20in,eine%20Parameterform%20einer%20Geradengleichung%20beschrieben.
	static calculatePlaneIntersection = function(planeA, planeB){
		//plane A
		let n = planeA.u.clone().cross(planeA.v);
		let d = n.dot(planeA.p);

		//plane B
		let p = planeB.p;
		let u = planeB.u;
		let v = planeB.v;

		if(n.dot(u)==0.0 && n.dot(v)==0.0){
			return null; //parallel
		}

		if(n.dot(u)==0.0){
			let s = u;
			u = v;
			v = s;
		}

		let straight = {p:null,u:null}; 

		straight.p = p.clone().add(  u.clone().multiplyScalar(  (d-n.dot(p)) / n.dot(u) ) );
		straight.u = v.clone().sub(  u.clone().multiplyScalar(  (  n.dot(v)) / n.dot(u) ) );

		return straight;
	}
		


	static calculatePositions2D = function(viewModel){

		let elements = viewModel.elements;
		if(!elements || elements.length==0){
			return;
		}

		//order by bounds area size from large to small
		let orderedElements = [];
		orderedElements.push(...elements);
		orderedElements.sort(function(a, b){
			return (b.bounds.area) - (a.bounds.area);
		});

		//reset all position2D values
		for(let idx=0;idx<orderedElements.length;idx++){
		  orderedElements[idx].position2D = new paper.Point(0,0);
		}

		let space = 20;

		//get all width
		let allWidth = 0;
		let allHeight = 0;
		for(let idx=0;idx<orderedElements.length;idx++) {
			let element = orderedElements[idx];
			allWidth += element.bounds.width + space;
			allHeight += element.bounds.height + space;
		}

		//now calculate positions

		let rowWidth = Math.max((allHeight / Math.sqrt(orderedElements.length)), (allWidth / Math.sqrt(orderedElements.length)));

		let maxHeight = 0;
		let maxAllHeight = 0;
		let maxAllWidth = 0;
		let posX = 0;
		let posY = 0;
		for(let idx=0;idx<orderedElements.length;idx++) {
			let element = orderedElements[idx];
			let bounds = element.bounds;
			maxHeight = Math.max(maxHeight, bounds.height);
			
			let deltaX = bounds.left;
			let deltaY = bounds.top;

			element.position2D = new paper.Point(posX-deltaX, posY-deltaY);

			maxAllWidth = Math.max(maxAllWidth, element.position2D.x+deltaX+bounds.width);
			maxAllHeight = Math.max(maxAllHeight, element.position2D.y+deltaY+bounds.height);

			if(posX>rowWidth){
				posY+=maxHeight + space;
				maxHeight = 0;
				posX = 0;
			} else {
				posX += bounds.width + space;
			}
		}

		//move all to center
		for(let idx=0;idx<orderedElements.length;idx++) {
			let element = orderedElements[idx];
			element.position2D.x -= maxAllWidth/2;
			element.position2D.y -= maxAllHeight/2;
		}
	}

	static calculatePositions3D = function(viewModel){

		let elements = viewModel.elements;
		if(!elements || elements.length==0){
			return;
		}

		//order by bounds area size from large to small
		let orderedElements = [];
		orderedElements.push(...elements);
		orderedElements.sort(function(a, b){
			return (b.bounds.area) - (a.bounds.area);
		});

		//reset all position3D values
		for(let idx=0;idx<orderedElements.length;idx++){
		  orderedElements[idx].position3D = new Point(0.0, 0.0, 0.0);
		}

		let space = 20;

		//get all width
		let allWidth = 0;
		let allHeight = 0;
		for(let idx=0;idx<orderedElements.length;idx++) {
			let element = orderedElements[idx];
			allWidth += element.bounds.width + space;
			allHeight += element.bounds.height + space;
		}

		//now calculate positions

		let rowWidth = Math.max((allHeight / Math.sqrt(orderedElements.length)), (allWidth / Math.sqrt(orderedElements.length)));

		let maxHeight = 0;
		let maxAllHeight = 0;
		let maxAllWidth = 0;
		let posX = 0;
		let posY = 0;
		for(let idx=0;idx<orderedElements.length;idx++) {
			let element = orderedElements[idx];
			let bounds = element.bounds;
			maxHeight = Math.max(maxHeight, bounds.height);
			
			let deltaX = bounds.left;
			let deltaY = bounds.top;

			element.position3D = new Point(posX-deltaX, posY-deltaY, 0.0);

			maxAllWidth = Math.max(maxAllWidth, element.position3D.x+deltaX+bounds.width);
			maxAllHeight = Math.max(maxAllHeight, element.position3D.y+deltaY+bounds.height);

			if(posX>rowWidth){
				posY+=maxHeight + space;
				maxHeight = 0;
				posX = 0;
			} else {
				posX += bounds.width + space;
			}
		}

		//move all to center
		for(let idx=0;idx<orderedElements.length;idx++) {
			let element = orderedElements[idx];
			element.position3D.x -= maxAllWidth/2;
			element.position3D.y -= maxAllHeight/2;
		}
	}

	static uniteOne = function(paperItem_){
		let paperItem = paperItem_;
		let united = new paper.Path();
		if(paperItem instanceof paper.Group){
		  let children = paperItem.children;
		  for(let idx = 0;idx<children.length;idx++){
			let child = children[idx];
			united = united.unite(Utils.uniteOne(child));
		  }
		} else if(paperItem instanceof paper.Shape){
			return paperItem.toPath();
		} else {
		  return paperItem;
		}
		return united;
	  }
	  
	  static uniteAll = function(...paperItems){
		let result = null;
		for(let idx=0;idx<paperItems.length;idx++){
			let paperItem = paperItems[idx];
			if(result==null){
				result = Utils.uniteOne(paperItem);
			} else {
				result.unite(Utils.uniteOne(paperItem));
			}
		}
		return result;
	  }

	static convertMouseToWorld = function(camera, mouseX, mouseY, windowWidth, windowHeight, targetZ){
		targetZ = targetZ || 0;
		var vec = new THREE.Vector3(); // create once and reuse
		var pos = new THREE.Vector3(); // create once and reuse

		vec.set(
			( mouseX / windowWidth ) * 2 - 1,
			- ( mouseY / windowHeight ) * 2 + 1,
			0.5 );

		vec.unproject( camera );
		vec.sub( camera.position ).normalize();
		var distance = (targetZ- camera.position.z) / vec.z;
		pos.copy( camera.position ).add( vec.multiplyScalar( distance ) );
		return pos;
	}

	static convertWorldToScreen = function(pos3D, windowWidth, windowHeight){
		var pos = pos3D.clone();
		pos.project(camera);
		var widthHalf = windowWidth / 2;
		var heightHalf = windowHeight / 2;
		pos.x = ( pos.x * widthHalf ) + widthHalf;
		pos.y = - ( pos.y * heightHalf ) + heightHalf;
		return pos;
	}
	
}

const r = function(number){
	return Math.round(number*1000)/1000;
}

exports.PointUtils = PointUtils;
exports.Utils = Utils;
exports.AssetUtils = AssetUtils;