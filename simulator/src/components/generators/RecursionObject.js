const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const {Vector} = require('../shared/data')
const {Point} = require('../shared/data')
const {Model}  = require('../shared/model')
const paper = require('paper');
const {PaperOffset} = require('paperjs-offset');

class RecursionObject  {
	
	constructor() {
	}
	
	static ZERO = new paper.Point(0.0,0.0);
	
    getAttribute(key){
        let array = this.objectDataModel.modelData;
        for(var idx =0;idx<array.length;idx++) {
            let v = array[idx];
            if(v.name == key){
                return v['value'];
            }
        }
        return null;
    }

	createModel(objectDataModel) {
		paper.setup();

		this.objectDataModel = objectDataModel;
		this.model = new Model();
		this.materialThickness = this.getAttribute("materialThickness");
		this.snowflakeSize     = this.getAttribute("snowflakeSize");
		this.elementWidth      = this.getAttribute("elementWidth");
		this.generalCountElements     = this.getAttribute("generalCountElements");
		this.recursionDepth    = this.getAttribute("recursionDepth");
		this.lengthFactor      = this.getAttribute("lengthFactor");
		this.widthFactor       = this.getAttribute("widthFactor");
		this.lengthFactor2     = this.getAttribute("lengthFactor2");
		this.widthFactor2      = this.getAttribute("widthFactor2");
		this.ringDiameter      = this.getAttribute("ringDiameter");
		this.ringWidth         = this.getAttribute("ringWidth");
		this.ringPosition      = this.getAttribute("ringPosition");
		this.angle             = this.getAttribute("angle");

		this.varCountX            = this.getAttribute("varCountX");
		this.varCountY            = this.getAttribute("varCountY");
		this.varElementWidth      = this.getAttribute("varElementWidth");
		this.varCountElements     = this.getAttribute("varCountElements");
		this.varRecursionDepth    = this.getAttribute("varRecursionDepth");
		this.varLengthFactor      = this.getAttribute("varLengthFactor");
		this.varWidthFactor       = this.getAttribute("varWidthFactor");
		this.varLengthFactor2     = this.getAttribute("varLengthFactor2");
		this.varWidthFactor2      = this.getAttribute("varWidthFactor2");
		this.varAngle             = this.getAttribute("varAngle");
		
		
		

		this.designModel = this.createDesignModel();
		this.model.viewModel  = this.createViewModel();
		return this.model;
	}
	
	getRandomInt(max) {
		return Math.floor(Math.random() * max);
	}

	getRandom(max) {
		return Math.random() * max;
	}

	createDesignModel() {
		let designModel = new Object();
		designModel.createModelElementSnowflake = function(){
			let modelElement = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let path = this.createSnowflakePath(RecursionObject.ZERO, 
					this.materialThickness, 
					this.snowflakeSize, 
					this.elementWidth   + this.getRandom(this.varElementWidth),
					this.generalCountElements  + this.getRandomInt(this.varCountElements),
					this.recursionDepth + this.getRandomInt(this.varRecursionDepth),
					this.lengthFactor   + this.getRandom(this.varLengthFactor),
					this.widthFactor    + this.getRandom(this.varWidthFactor),
					this.lengthFactor2  + this.getRandom(this.varLengthFactor2),
					this.widthFactor2   + this.getRandom(this.varWidthFactor2),
					this.ringDiameter,
					this.ringWidth,
					this.ringPosition,
					this.angle,
					this.varAngle
				 );
			paperPath.path = path;
			modelElement.referenceElement = paperPath;
			return modelElement;
		}.bind(this);

		designModel.createModelElementRecursionObject = function(){
			
			let path = this.createRecursionObject(RecursionObject.ZERO, 
					this.materialThickness, 
					this.snowflakeSize, 
					this.elementWidth   + this.getRandom(this.varElementWidth),
					this.generalCountElements  + this.getRandomInt(this.varCountElements),
					this.recursionDepth + this.getRandomInt(this.varRecursionDepth),
					this.lengthFactor   + this.getRandom(this.varLengthFactor),
					this.widthFactor    + this.getRandom(this.varWidthFactor),
					this.lengthFactor2  + this.getRandom(this.varLengthFactor2),
					this.widthFactor2   + this.getRandom(this.varWidthFactor2),
					this.ringDiameter,
					this.ringWidth,
					this.ringPosition,
					this.angle,
					this.varAngle
				 );
			let modelElement = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			paperPath.path = path;
			modelElement.referenceElement = paperPath;
			return modelElement;
			
		}.bind(this);
		
		return designModel;
	}

	createViewModel() {
		let viewModel = new ViewModel();

		
		let ringElementTop1 = this.designModel.createModelElementRecursionObject();
		ringElementTop1.texture = "wooden-plank-texture.jpg";
		ringElementTop1.materialThickness = this.materialThickness;
		ringElementTop1.position3D = new Point(0.0, 0.0, 0.0);
		ringElementTop1.rotation3D = new Vector(0.0, 0.0, 0.0);
		viewModel.addElement(ringElementTop1);

		Utils.calculatePositions2D(viewModel);
		return viewModel;
	}

	createRecursionObject(
		c,  //center of object
		materialThickness,
		snowflakeSize,
		elementWidth,
		count,
		recursionDepth,
		lengthFactor,
		widthFactor,
		lengthFactor2,
		widthFactor2,
		ringDiameter,
		ringWidth,
		ringPosition,
		angle,
		varAngle
		) {
			//add functions like random, or length
			//add optional hole at the end
			//add border somehow ... collect joint points for borders
			//intended to create tree
			//fix center movement problem in case of scaling
			//add bezier object
			//add multi data for input
		let recursionData = 
			[
				// { 
				// 	id: "star",
				// 	isTemplate: true,
				// 	from: 10,
				// 	line: 100,
				// 	width: 8,
				// 	count: 6,
				// 	angle: 0,
				// 	rotate: 60,
				// 	child: [
				// 		{
				// 			line: 30,
				// 			width: 6,
				// 			count: 1,
				// 			angle: 60,
				// 			start: 10,
				// 			move: 30,
				// 			child: [
				// 				{
				// 					line: 8,
				// 					width: 3,
				// 					count: 1,
				// 					angle: 60,
				// 					start: 50,
				// 					move: 10,
				// 				},
				// 				{
				// 					line: 8,
				// 					width: 3,
				// 					count: 1,
				// 					angle: -60,
				// 					start: 45,
				// 					move: 10,
				// 				}
				// 			]
				// 		},
				// 		{
				// 			line: 30,
				// 			width: 6,
				// 			count: 1,
				// 			angle: -60,
				// 			start: 10,
				// 			move: 30,
				// 			child: [
				// 				{
				// 					line: 8,
				// 					width: 3,
				// 					count: 1,
				// 					angle: 60,
				// 					start: 50,
				// 					move: 10,
				// 				},
				// 				{
				// 					line: 8,
				// 					width: 3,
				// 					count: 1,
				// 					angle: -60,
				// 					start: 45,
				// 					move: 10,
				// 				}
				// 			]
				// 		}
				// 	]
				// },
				// {
				// 	isPath: true,
				// 	from: 10,
				// 	line: 100,
				// 	count: 6,
				// 	angle: 0,
				// 	rotate: 60,
				// 	child: [{
				// 			ref: "star",
				// 			scale: 0.5,
				// 			start: 50
				// 		}
				// 	]
				// },
				// {
				// 	isPath: false,
				// 	from: {x:0, y:90},
				// 	line: {x1:0, y1:0, x2:0, y2:100, width:5},
				// 	count: 6,
				// 	angle: 0,
				// 	rotate: 60
				// },
				// {
				// 	isPath: false,
				// 	from: {x:0, y:90},
				// 	circle: {x:0, y:0, radius:45, width:5},
				// 	count: 6,
				// 	angle: 0,
				// 	rotate: 60,
				// },
				{
					isPath: false,
					// line:{x1:0, y1:0, x2:0, y2:100, width:5},
					curve: {segments:[{px:0,py:0,hix:0,hiy:0,hox:50,hoy:30}, {px:90,py:0,hix:-50,hiy:-30,hox:0,hoy:0}], closed:false, width:5},
					//circle: {x:0, y:0, radius:45, width:5},
					child: [{
								pathGroup: {
									count:12, //if path is closed, then it is avoided to set objects at the same location.
									mode:'CLONE', //CLONE (default) | GENERATE
									//path: {circle: {x:0, y:0, radius:45, width:5}}, //or use parent path/offset if ommitted
									orientation: 'NORMALS', //NORMALS (default) | TANGENTS | ORIGINAL
									start:0, 
									end:100, 
									unit:'PERCENT', //unit of start and end - % of path length (default) | cm of path length | deg
									child: [ 
										 {line:{x1:0, y1:0, x2:0, y2:10, width:3}},
										//{curve: {segments:[{px:0,py:0,hix:0,hiy:0,hox:50,hoy:30}, {px:90,py:0,hix:-50,hiy:-30,hox:0,hoy:0}], closed:false, width:5}}
									]
								}
							}]
				}
				// {
					// circle: {x:0, y:0, radius:45, width:5},
					// child: [{
					// 		pathGroup: {
					// 			count:6, //if path is closed, then it is avoided to set objects at the same location.
					// 			mode:'CLONE', //CLONE (default) | GENERATE
					// 			//path: {circle: {x:0, y:0, radius:45, width:5}}, //or use parent path/offset if ommitted
					// 			orientation: 'NORMALS', //NORMALS (default) | TANGENTS | ORIGINAL
					// 			start:0, 
					// 			end:100, 
					// 			unit:'PERCENT', //unit of start and end - % of path length (default) | cm of path length | deg
					// 			child: [ 
					// 				{line:{x1:0, y1:0, x2:0, y2:100, width:5} }
					// 			]
					// 		}
							// ,
							// circularGroup: {
							// 	count:6, //quantity of objects distributed equally in the given start/end range. rotation angle is start + (end-start)/(count)
							// 	mode:'CLONE', //CLONE (default) | GENERATE
							// 	start:0, //degree (default 0)  //if end-start!=360 then one object is positioned at start and one at end and others are distributed equally.
							// 	end:360, //degree (default 360)
							// 	child: [ 
							// 		{line:{x1:0, y1:0, x2:0, y2:100, width:5} }
							// 	]
							// },
							// arrayGroup:{
							// 	countX:10, 
							// 	countY:10,
							// 	mode:'CLONE', //CLONE (default) | GENERATE
							// 	distanceX:10, 
							// 	distanceY:10, 
							// 	shiftY:10, 
							// 	shiftX:10,
							// 	child: [ 
							// 		{line:{x1:0, y1:0, x2:0, y2:100, width:5} }
							// 	]
							// },
							
				// 		}
				// 		]
				// }
				// ,
				// {
				// 	isPath: false,
				// 	from: {x:0, y:91},
				// 	curve: {segments:[{px:0,py:0,hix:0,hiy:0,hox:50,hoy:30}, {px:90,py:0,hix:-50,hiy:-30,hox:0,hoy:0}], closed:false, width:5},
				// 	count: 6,
				// 	angle: 0,
				// 	rotate: 60
				// }

				
				
			];

		let path = this.createRecursionObjectPart(c, recursionData, recursionData, null);
		// let path1 = this.uniteAll(path.o);
		return path.o;
	}


	createRecursionObjectPart(c, allRecursionData,recursionData, parentPath){
		
		let dat = recursionData;
		
		if(Array.isArray(recursionData)){
			let paths = [];
			for(let idx=0;idx<recursionData.length;idx++){
				let d = recursionData[idx];
				let p = this.createRecursionObjectPart(c, allRecursionData, d, parentPath);
				if(p!=null && p!=undefined){
					this.append(paths, p.o);
				}
			}			
			return {o:this.uniteAll(paths), p:parentPath};
		}


		

		let isTemplate = dat.isTemplate || false;
		let id = dat.id;
		let isPath  = dat.isPath || false;
		let rf = dat.ref;
		let li = dat.line;
		let ci = dat.circle;
		let cu = dat.curve;
		let pg = dat.pathGroup;
		let fr = dat.from   || new paper.Point(0.0, 0.0);
		let co = dat.count  || 1.0;
		let st = dat.start  || 0.0;
		let mo = dat.move   || 0.0;
		let an = dat.angle  || 0.0;
		let ro = dat.rotate || 0.0;
		let sc = dat.scale  || 1.0;
		
		let ch = dat.child  || [];
		let fo = dat.follow || {path:'PATH', transform:'NORMALS', start:0, end:100};//PATH OUTLINE NORMALS TANGENTS

		if(isTemplate){
		 	return null;
	   	}

		if(ro>0.0) {
			let paths = [];
			for(let idc=0; idc<co; idc++) {
				let d = this.clone(recursionData);
				d.rotate = null;
				d.angle = an + idc*ro;
				let p = this.createRecursionObjectPart(c, allRecursionData, d, parentPath);
				if(p!=null && p!=undefined){
					this.append(paths, p.o);
				}
			}
			return {o:this.uniteAll(paths), p:parentPath};
		}

		if(mo>0.0) {
			let paths = [];
			for(let idc=0; idc<co; idc++) {
				let d = this.clone(recursionData);
				d.move = null;
				d.start = st + idc*mo;
				let p = this.createRecursionObjectPart(c, allRecursionData, d, parentPath);
				if(p!=null && p!=undefined){
					this.append(paths, p.o);
				}
			}
			return {o:this.uniteAll(paths), p:parentPath};
		}

		let res;
		if(rf!=null && rf!=undefined){
			res = this.createRef(c, rf, allRecursionData, parentPath);
			let p = res.o;
			p = this.rotateAllPaths(c, an, p);
			//TODO res.o = this.translateAllPaths(p, parentPath);
		}
		if(li!=null && li!=undefined){
			res = this.createLine(fr, li);
		}

		if(ci!=null && ci!=undefined){
			res = this.createCircle(fr, ci);
		}

		if(cu!=null && cu!=undefined){
			res = this.createCurve(fr, cu);
		}

		if(pg!=null && pg!=undefined){
			res = this.createPathGroup(fr, pg, allRecursionData, parentPath);
		}
		
		let pathOffset = res.o;
		let pathLine = res.p;
		let ps = [];

		if(!isPath){
			this.append(ps, pathOffset);
		}
		
		//create all children
		if(ch!=null && ch!=undefined){
			for(let idch=0;idch<ch.length;idch++){
				let recD = ch[idch];
				let p = this.createRecursionObjectPart(c, allRecursionData, recD, pathLine);
				if(p!=null && p!=undefined){
					this.append(ps, p.o);
				}
			}
		}
		let path = this.uniteAll(ps);
		// path = this.scaleAllPaths(c, sc, path);
		// path = this.rotateAllPaths(c, an, path);
		// path = this.translateAllPaths(st, path, parentPath);
		
		
		return {o:path, p:pathLine};
	}

	

	rotateAllPaths(c, an, path){
		if(an>0.0 || an<0.0) {
			path = this.each(path, function(p){
				return p.rotate(an, c);
			});
		}
		return path;
	}

	translateAllPaths(path, vec){
		if(vec!==null) {
			path = this.each(path, function(p){
				p.position.x += vec.x;
				p.position.y += vec.y;
				return p;
			});
		}
		return path;
	}

	scaleAllPaths(c, fac, path){
		if(fac>0.0 || fac<0.0) {
			path = this.each(path, function(p){
				return p.scale(fac, c);
			});
		}
		return path;
	}

	findTemplateByRef(refId, data){
		for(let idx=0;idx<data.length;idx++){
			let d = data[idx];
			if(d.id === refId){
				return d;
			}
		}
		return null;
	}

	clone(obj){
		return {...obj};
	}

	append(arr, data){
		if(Array.isArray(data)){
			for(let idx=0;idx<data.length;idx++){
				arr.push(data[idx]);
			}
		} else {
			arr.push(data);
		}
	}

	each(data, fn){
		if(Array.isArray(data)){
			let res = [];
			for(let idx=0;idx<data.length;idx++){
				let d = data[idx];
				let r = fn(d);
				res.push(r);
			}
			return res;
		} else {
			return fn(data);
		}
	}

	createRef(c, rf, allRecursionData, parentPath){
		let template = this.findTemplateByRef(rf, allRecursionData);
		template = this.clone(template);
		template.isTemplate = false;
		let p = this.createRecursionObjectPart(c, allRecursionData, template, parentPath);
		return p;
	}

	createLine(pivot, line){
		let  path = new paper.Path.Line({
			from: [pivot.x + line.x1, pivot.y + line.y1],
			to:   [pivot.x + line.x2, pivot.y + line.y2],
			strokeColor: 'black'
		});
		
		let strokePath = PaperOffset.offsetStroke(
			path,
			line.width/2.0,
			{ cap: 'round' }
		);
		strokePath.fillColor = 'transparent';
		strokePath.strokeColor = 'blue';
		strokePath.strokeWidth = 1;
		return {o:strokePath, p:path};
	}

	createCircle(pivot, circle){
		let radius = circle.radius;
		let width = circle.width;
		let x = pivot.x+circle.x;
		let y = pivot.y+circle.y;

		let  path = new paper.Path.Circle(new paper.Point(x, y), radius);
		path = path.rotate(-90,pivot);
		
		let strokePath = PaperOffset.offsetStroke(
			path,
			width/2.0,
			{ cap: 'round' }
		);
		strokePath.fillColor = 'transparent';
		strokePath.strokeColor = 'blue';
		strokePath.strokeWidth = 1;
		return {o:strokePath, p:path};
	}

	createCurve(pivot, curve){
		let width = curve.width;
		let x = pivot.x;
		let y = pivot.y;

		let path = new paper.Path();
		curve.segments.forEach(segment => {
			let p = new paper.Point(segment.px+x, segment.py+y);
			let hi = new paper.Point(segment.hix, segment.hiy);//handle in
			let ho = new paper.Point(segment.hox, segment.hoy);//handle out
			path.add(new paper.Segment(p, hi, ho));
		});

		path.closed = curve.closed || false;
		
		let strokePath = PaperOffset.offsetStroke(
			path,
			width/2.0,
			{ cap: 'round' }
		);
		strokePath.fillColor = 'transparent';
		strokePath.strokeColor = 'blue';
		strokePath.strokeWidth = 1;
		return {o:strokePath, p:path};
	}

	createPathGroup(pivot, pathGroup, allRecursionData, parentPath){
		let co = pathGroup.count       || 1;          //if path is closed, then it is avoided to set objects at the same location.
		let mo = pathGroup.mode        || 'CLONE';    //CLONE (default) | GENERATE
        let pa = pathGroup.path        || parentPath; //or use parent path/offset if ommitted
		let or = pathGroup.orientation || 'NORMALS';  //NORMALS (default) | TANGENTS | ORIGINAL
		let st = pathGroup.start       || 0;          //start at path position
		let en = pathGroup.end         || 100;        //end at path position
		let un = pathGroup.unit        || 'PERCENT';  //unit of start and end - PERCENT % of path length (default) | METRIC cm of path length
		let ch = pathGroup.child       || [];         //child objects

		let isModeClone           = mo==='CLONE';
		let isModeGenerate        = mo==='GENERATE';
		

		

		//calculate the position and rotation angle based on the given path

		let pathDataArray = this.calculatePathData(pa, co, st, en, un, or);

		let paths  = [];

		for(let idp=0;idp<pathDataArray.length;idp++){
			let pathData = pathDataArray[idp];
			let degree = pathData.rotation;
			let location = pathData.location;
			
			if(ch.length>0){
				let ps = [];
				for(let idch=0;idch<ch.length;idch++){
					let p = this.createRecursionObjectPart(pivot, allRecursionData, ch[idch], pa);
					if(p!=null && p!=undefined){
						this.append(ps, p.o);
					}
				}
				let path = this.uniteAll(ps);
				//path = this.scaleAllPaths(c, sc, path);
				path = this.rotateAllPaths(pivot, degree-90, path);
				path = this.translateAllPaths(path, location.point);

				this.append(paths, path);
			}
		}

		let strokePath = this.uniteAll(paths);
		return {o:strokePath, p:pa};
	}

	calculatePathData(path, count, start, end, unit, orientation){
		let pathData = [];

		let isOrientationNormals  = orientation==='NORMALS';
		let isOrientationTangents = orientation==='TANGENTS';
		let isUnitPercent         = unit==='PERCENT';
		let isUnitMetric          = unit==='METRIC';
		
		let pathClosed  = path.closed;
		let pathLength  = path.length;

		let startOffset = null;
		if(isUnitPercent){
			startOffset = start * pathLength / 100.0;
		}
		if(isUnitMetric){
			startOffset = start;
		}
		let endOffset = null;
		if(isUnitPercent){
			endOffset = end * pathLength / 100.0;
		}
		if(isUnitMetric){
			endOffset = end;
		}
		if(startOffset>pathLength)startOffset=pathLength;
		if(startOffset<0.0)startOffset=0.0;
		if(endOffset>pathLength)endOffset=pathLength;
		if(endOffset<0.0)endOffset=0.0;

		let distance = null;
		
		let extra = 0;
		if(!pathClosed){
			extra = 1;
		}
		if(pathClosed && isUnitPercent && (start!==0.0 || end!=100.0)){
			extra = 1;
		}




		distance  = (endOffset - startOffset)/(count-extra);
		
		for(let idx=0; idx<count; idx++){
			let offset = pathLength - (startOffset + idx*distance);
			let pa_lo = path.getLocationAt(offset);
			let vec = new paper.Point(0,1);
			if(isOrientationTangents){
				vec = path.getTangentAt(offset);
			}
			if(isOrientationNormals){
				vec = path.getNormalAt(offset);
			}
			
			let degree = vec.angleInDegrees; //Math.atan2(vec.y, vec.x) * 180 / Math.PI;
			this.append(pathData, {location: pa_lo, rotation: degree});
		}
		return pathData;
	}


	uniteAll(_pathArray){
		let pathArray = [..._pathArray];
		if(pathArray.length===1){
			return pathArray[0];
		} else if(pathArray.length>1) {

			let intersectionFound = false;
			do {
				intersectionFound = false;
				for(var idp = 0; idp<pathArray.length; idp++){
					let path1 = pathArray[idp];
					if(path1==null){
						continue;
					}
					for(var idn = idp+1; idn<pathArray.length; idn++){
						let path2 = pathArray[idn];
						if(path2==null){
							continue;
						}
						if(path1.intersects(path2)){
							pathArray[idp] = path1 = path1.unite(path2);
							pathArray[idn] = path2 = null;
							intersectionFound = true;
						} 
					}
				}
			} while(intersectionFound);

			return this.dropNull(pathArray);
		} else {
			return null;
		}
	}

	dropNull(array){
		let resArray = [];
		for(var idn = 0; idn<array.length; idn++){
			let d = array[idn];
			if(d!=null){
				resArray.push(d);
			}
		}
		return resArray;
	}

	createRotatedCopies(
		c,// rotation center of object
		path, 
		count){
		let resultPathArray  = [];
		for(var idx = 0; idx<count; idx++) {
			let alpha = (360.0/count) * idx;
			let rotatedPath = path.clone();
			rotatedPath = rotatedPath.rotate(alpha, c);
			resultPathArray.push(rotatedPath);
		}
		return resultPathArray;
	}

	

	
}

exports.RecursionObject = RecursionObject;