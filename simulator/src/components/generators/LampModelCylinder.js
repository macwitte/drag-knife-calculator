const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {Vector} = require('../shared/data')
const {Point} = require('../shared/data')
const {Model}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const paper = require('paper');

class LampModelCylinder  {
	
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
		
		
		this.generalLampRadius           = this.getAttribute("generalLampRadius");
		this.generalLampHolderRadius     = this.getAttribute("generalLampHolderRadius");
		this.generalLampCableRadius      = this.getAttribute("generalLampCableRadius");
		this.generalCountElements        = this.getAttribute("generalCountElements");
		this.elementHeight               = this.getAttribute("elementHeight");
		this.elementMaterialThickness    = this.getAttribute("elementMaterialThickness");
		this.elementWidthTop             = this.getAttribute("elementTopWidth");
		this.elementWidthBottom          = this.getAttribute("elementBottomWidth");
		this.elementTopHeight            = this.getAttribute("elementTopHeight");
		this.elementBottomHeight         = this.getAttribute("elementBottomHeight");
		this.elementBumpHeight           = this.getAttribute("elementBumpHeight");
		this.topRingPosition             = this.getAttribute("topRingPosition");
		this.topRingMaterialThickness    = this.getAttribute("topRingMaterialThickness");
		this.topRingCountHoles           = this.getAttribute("topRingCountHoles");
		this.topRingCableGapWidth        = this.getAttribute("topRingCableGapWidth");
		this.topOuterCircleWidth         = this.getAttribute("topRingOuterWidth");
		this.topInnerCircleWidth         = this.getAttribute("topRingInnerWidth");
		this.topRingInnerSideRadiusLeft  = this.getAttribute("topRingInnerSideRadiusLeft");
		this.topRingInnerSideRadiusRight = this.getAttribute("topRingInnerSideRadiusRight");
		this.topRingGapDegree            = this.getAttribute("topRingGapDegree");
		this.botRingPosition             = this.getAttribute("bottomRingPosition");
		this.botRingMaterialThickness    = this.getAttribute("botRingMaterialThickness");
		this.botRingOuterWidth           = this.getAttribute("botRingOuterWidth");

		
		this.topRingGapDegree /= 2.0;
		 
		this.topRingKerf = 10;
		this.botRingKerf = 10;
		this.topRingOuterCircleRadius = this.generalLampRadius;
		this.topRingInnerCircleRadius = this.generalLampCableRadius;
	   	this.topRingMiddleCircleRadius = this.topRingOuterCircleRadius-this.topOuterCircleWidth;
	   	this.topRingMiddleInnerRadius  = this.topRingInnerCircleRadius+this.topInnerCircleWidth;
		this.topRingInnerSideRadiusLeft = this.topRingInnerSideRadiusLeft;
		this.topRingInnerSideRadiusRight = this.topRingInnerSideRadiusRight;

		this.botRingWidth = this.botRingOuterWidth;
		this.ropRadiusWidth = this.elementTopRadius;
		this.botRadiusWidth = this.elementBottomRadius;
		this.height = this.elementHeight;
		
		this.topRingRadius = this.generalLampRadius;
		this.botRingRadius = this.generalLampRadius;
		this.topRingCountHoles =  this.topRingCountHoles;
		
		this.designModel = this.createDesignModel();
		this.model.viewModel  = this.createViewModel();
		return this.model;
	}
	
	createDesignModel() {
		let designModel = new Object();
		
		designModel.createModelElementRingTop = function(){
			let modelElementRingTop = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let ringElementTop = Utils.createRingElement(
				this.elementMaterialThickness, 
				this.topRingRadius,    
				this.topRingKerf,   
				5.0, 
				3.0,
				this.topOuterCircleWidth, 
				this.generalCountElements, 
				false,
				false,
				this.topRingInnerCircleRadius,
				this.topRingMiddleInnerRadius,
				this.topRingInnerSideRadiusLeft,
				this.topRingInnerSideRadiusRight,
				this.topRingCableGapWidth,
				this.topRingCountHoles,
				this.topRingGapDegree
				);
			paperPath.path = ringElementTop;
			modelElementRingTop.referenceElement = paperPath;
			return modelElementRingTop;
		}.bind(this);
		
		designModel.createModelElementRingBottom = function(){
			let modelElementRingBottom = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let ringElementBottom = Utils.createRingElement(
				this.elementMaterialThickness,  
				this.botRingRadius, 
				this.botRingKerf, 
				5.0, 
				3.0, 
				this.botRingWidth, 
				this.generalCountElements, 
				true);
			paperPath.path = ringElementBottom;
			modelElementRingBottom.referenceElement = paperPath;
			return modelElementRingBottom;
		}.bind(this);

		designModel.createModelElementSide = function(viewModelElementTemplate){
			let elementBoxLength = 3.0;//TODO
			let b = 5.0;
			let modelElementSide = new ViewModelElement();
			if(viewModelElementTemplate===null || viewModelElementTemplate===undefined){
				let paperPath = new PaperPathModelElement();
				paperPath.path = this.createSideElement(this.generalLampRadius, this.topRingMaterialThickness, this.botRingMaterialThickness, this.elementMaterialThickness,  
					this.elementWidthTop, this.elementWidthBottom, this.ropRadiusWidth, this.botRadiusWidth, 10, 10, this.height,
					elementBoxLength, b, this.elementBumpHeight, this.topRingPosition, this.botRingPosition,
					this.elementTopHeight,
					this.elementBottomHeight
					);
				modelElementSide.referenceElement = paperPath;
			} else {
				let paperPath = new PaperPathModelElement();
				paperPath.path = viewModelElementTemplate.referenceElement.path;
				modelElementSide.referenceElement = paperPath;
			}
			return modelElementSide;

		}.bind(this);

		return designModel;
	}

	createViewModel() {
		let viewModel = new ViewModel();

		let ringElementTop = this.designModel.createModelElementRingTop();
		ringElementTop.texture = "wooden-plank-texture.jpg";
		ringElementTop.materialThickness = this.topRingMaterialThickness;
		ringElementTop.position3D = new Point(0.0, this.topRingPosition, 0.0);
		ringElementTop.rotation3D = new Vector(-90.0, 0.0, 0.0);
		viewModel.addElement(ringElementTop);
		
		let ringElementBottom = this.designModel.createModelElementRingBottom();
		ringElementBottom.texture = "wooden-plank-texture.jpg";
		ringElementBottom.materialThickness = this.botRingMaterialThickness;
		ringElementBottom.position3D = new Point(0.0, this.botRingPosition, 0.0);
		ringElementBottom.rotation3D = new Vector(-90.0, 0.0, 0.0);
		viewModel.addElement(ringElementBottom);
		
		let viewModelElementTemplate = this.designModel.createModelElementSide();
		for(var idx = 0; idx<this.generalCountElements; idx++) {
			let sideElement = this.designModel.createModelElementSide(viewModelElementTemplate);
			sideElement.texture = "wooden-plank-texture.jpg";
			sideElement.materialThickness = this.elementMaterialThickness;
			sideElement.position3D = new Point(0.0, 0.0, 0.0);
			sideElement.rotation3D = new Vector(0.0, (idx)*(360.0/(this.generalCountElements)) + 90, 0.0);
			viewModel.addElement(sideElement);
		}

		viewModel.assets = [
			{
				path: "../../assets/lightbulb.glb",
				position3D: new Point(0.0, this.topRingPosition - this.topRingMaterialThickness/2.0, 0.0),
				rotation3D: new Vector(0.0, 0.0, 0.0)
			}
		]; 

		Utils.calculatePositions2D(viewModel);

		return viewModel;
	}
	
	createSideElement(
			lampRadius1,
			topRingMaterialThickness,
			botRingMaterialThickness,
			elementMaterialThickness,
			topRingWidth, 
			botRingWidth, 
			topRingRadius, 
			botRingRadius, 
			cleftLengthTop, 
			cleftLengthBottom, 
			elementHeight, //height without radius top or bottom
			elementBoxLength,
			b,
			elementBumpHeight,
			topRingPosition,
			bottomRingPosition,
			topHeight,
			bottomHeight
			) {  

	
		let lampRadiusTop    = lampRadius1 - cleftLengthTop;
		let lampRadiusBottom = lampRadius1 - cleftLengthBottom;

		let p0 = new paper.Point(lampRadiusTop - topRingWidth/2, elementHeight/2.0);
		let p1 = new paper.Point(lampRadiusTop + topRingWidth/2, elementHeight/2.0);
		let p2 = new paper.Point(lampRadiusBottom + botRingWidth/2, -elementHeight/2.0);
		let p3 = new paper.Point(lampRadiusBottom - botRingWidth/2, -elementHeight/2.0);

		let pts = [];
		pts.push(p0);
		pts.push(p1);
		pts.push(p2);
		pts.push(p3);

		let poy = pts[0].y;
		let puy = pts[3].y;
		let _doy = (elementHeight/2) - topRingPosition - topRingMaterialThickness/2;
		let _duy = (elementHeight/2) + bottomRingPosition - botRingMaterialThickness/2;
		let _dooy = _doy;
		let _duoy = Math.abs(_duy + botRingMaterialThickness);
		let pooy = poy - _dooy; 
		let puoy = puy + _duoy; 
		
		let maxWidth = Math.max(topRingWidth, botRingWidth);

		let path = new paper.Path();
		let arcTop = new paper.Path.Arc(new paper.Point(pts[0].x,pts[0].y),new paper.Point(pts[0].x+topRingWidth/2.0,pts[0].y+topHeight),new paper.Point(pts[1].x,pts[1].y));
		path.addSegments(arcTop.segments);
		let arcBottom  = new paper.Path.Arc(new paper.Point(pts[2].x,pts[2].y),new paper.Point(pts[2].x-botRingWidth/2.0,pts[2].y-bottomHeight),new paper.Point(pts[3].x,pts[3].y));
		path.addSegments(arcBottom.segments);
		path.closed = true;

		let gap1 = Utils.createGap(new paper.Point(lampRadiusBottom, puoy-(botRingMaterialThickness/2) ), elementBoxLength, botRingMaterialThickness, b, elementBumpHeight, true, maxWidth);
		let gap2 = Utils.createGap(new paper.Point(lampRadiusTop,    pooy-(topRingMaterialThickness/2) ),    elementBoxLength, topRingMaterialThickness,    b, elementBumpHeight, true, maxWidth);

		path = path.subtract(gap1);
		path = path.subtract(gap2);
		return path;
	}
	
	
}

exports.LampModelCylinder = LampModelCylinder;