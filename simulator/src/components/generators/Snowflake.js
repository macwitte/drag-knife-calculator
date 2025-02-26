const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const {Vector} = require('../shared/data')
const {Point} = require('../shared/data')
const {Model}  = require('../shared/model')
const paper = require('paper');

class Snowflake  {
	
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
			let path = this.createSnowflakePath(Snowflake.ZERO, 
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
		
		return designModel;
	}

	createViewModel() {
		let viewModel = new ViewModel();

		let w = 3.0;//distance between circles around snowflake body
		let s = this.snowflakeSize;
		let h =  Math.sqrt((s+w)*(s+w)-(s-w)*(s-w)/4.0);
		let posy = 0.0;
		let moveX = (this.varCountX * (s+w))/2.0;
		let moveY = (this.varCountY * h)/2.0;

		for(var idy = 0; idy<this.varCountY; idy++){
			let posx = 0.0;
			if(idy%2==0){
				posx = this.snowflakeSize/2.0;
			}
			for(var idx = 0; idx<this.varCountX; idx++){
				let snowflakeElement = this.designModel.createModelElementSnowflake();
				posx += this.snowflakeSize+w;
				snowflakeElement.texture = "wooden-plank-texture.jpg";
				snowflakeElement.materialThickness = this.materialThickness;
				snowflakeElement.position2D = new paper.Point(posx, posy + this.snowflakeSize);
				snowflakeElement.position3D = new Point(posx-moveX, posy-moveY, 0.0);
				snowflakeElement.rotation3D = new Vector(0.0, 0.0, 0.0);
				viewModel.addElement(snowflakeElement);
			}
			posy += h;
		}		

		Utils.calculatePositions2D(viewModel);
		Utils.calculatePositions3D(viewModel);

		return viewModel;
	}

	createSnowflakePath(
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

		let partPath = this.createSnowflakePartPath(c, snowflakeSize/2.0, elementWidth, recursionDepth, lengthFactor, widthFactor, lengthFactor2, widthFactor2, angle, varAngle); 
		let partPathArray = this.createRotatedCopies(c, partPath, count);
		let path = this.uniteAll(partPathArray);

		let scale = 1;//snowflakeSize / (path.bounds.height);
		path.scale(scale);
		let moveY = path.bounds.bottom - (path.bounds.height/2.0);
		path.position.y -= moveY;
		let maxY = this.getMaxYAt(path, c.x);
		

		if(ringDiameter > 0.0){

			let minRingWidth = elementWidth/widthFactor;
			for(var idx = 0; idx<recursionDepth; idx++) {
				minRingWidth *= widthFactor;				
			}

			minRingWidth *= scale;
	
			if(ringWidth < minRingWidth){
				ringWidth = minRingWidth;
			}

			ringPosition = maxY;
	
			let ringInner  = new paper.Path.Circle(new paper.Point(c.x,ringPosition), ringDiameter/2);
			let ringOuter  = new paper.Path.Circle(new paper.Point(c.x,ringPosition), ringDiameter/2 + ringWidth);
	
			//add hole
			path = path.unite(ringOuter);
			path = path.subtract(ringInner);

		}

		

		return path;
	}

	getMaxYAt(path, x){
		let yRange = 10000;
		let intersectionPath = new paper.Path.Line(new paper.Point(x,-yRange), new paper.Point(x,yRange));
		let intersections = path.getIntersections(intersectionPath);

		let maxY = -yRange;
		for(var i=0; i<intersections.length; i++){
			let intersection = intersections[i];
			if(intersection.point.y>maxY){
				maxY=intersection.point.y;
			}
		}
		return maxY;
	}

	uniteAll(pathArray){
		let result = null;
		if(pathArray.length===1){
			return pathArray[0];
		} else if(pathArray.length>1) {
			let path = pathArray[0];
			for(var idp = 1; idp<pathArray.length; idp++){
				let path2 = pathArray[idp];
				path = path.unite(path2);
			}

			return path;
			
		} else {
			return null;
		}
	}

	createSnowflakePartPath(p, length, width, depth, lengthFactor, widthFactor, lengthFactor2, widthFactor2, angle, varAngle){
		let length1 = length*lengthFactor;
		let width1 = width*widthFactor;
		let length2 = length1*lengthFactor2;
		let width2 = width1*widthFactor2;
		let path = new paper.Path();
		path.add(new paper.Point(p.x-width,p.y));
		path.add(new paper.Point(p.x-width,p.y+length));
		path.add(new paper.Point(p.x+width,p.y+length));
		path.add(new paper.Point(p.x+width,p.y));
		path.closed = true;

		let circle = new paper.Path.Circle(new paper.Point(p.x,p.y+length), width);
		path = path.unite(circle);

		let circle2 = new paper.Path.Circle(new paper.Point(0,0), width);
		path = path.unite(circle2);
		
		if(depth>0){

			let ar  = this.getRandom(varAngle);

			let subPartPath0  = this.createSnowflakePartPath(p, length1, width1, depth-1, lengthFactor, widthFactor, lengthFactor2, widthFactor2, angle, varAngle);
			let subPartPath1 = this.createSnowflakePartPath(p, length2, width2, depth-2, lengthFactor, widthFactor, lengthFactor2, widthFactor2, angle, varAngle);
			subPartPath1 = subPartPath1.rotate(angle+ar, new paper.Point(p.x, p.y));
			let subPartPath2 = this.createSnowflakePartPath(p, length2, width2, depth-2, lengthFactor, widthFactor, lengthFactor2, widthFactor2, angle, varAngle);
			subPartPath2 = subPartPath2.rotate(-(angle+ar), new paper.Point(p.x, p.y));
			let subPartPath = subPartPath0.unite(subPartPath1).unite(subPartPath2);
			subPartPath.position.y += length - width2/2;
			path = path.unite(subPartPath);
		}
		return path;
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

exports.Snowflake = Snowflake;