const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {Point}  = require('../shared/data')
const {Vector} = require('../shared/data')
const {Model}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const paper = require('paper')
const {Utils}  = require('../shared/utils')


class LampModelCurve {
	
	constructor() {
	}
		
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
		this.generalLampHolderRadius         = this.getAttribute("generalLampHolderRadius");
		this.generalLampRadius               = this.getAttribute("generalLampRadius");
		this.generalLampCableRadius          = this.getAttribute("generalLampCableRadius");
		this.generalCountElements            = this.getAttribute("generalCountElements");
		
		this.topRingPosition                 = this.getAttribute("topRingPosition");
		this.topRingMaterialThickness        = this.getAttribute("topRingMaterialThickness");
		
		this.botRingPosition                 = this.getAttribute("botRingPosition");
		this.botDiameterGap                  = this.getAttribute("botDiameterGap");
		this.botRingMaterialThickness        = this.getAttribute("botRingMaterialThickness");
		this.botRingPosition *= -1;
		
		this.elementWidth                    = this.getAttribute("elementWidth");
		this.elementMaterialThickness        = this.getAttribute("elementMaterialThickness");
		this.elementBumpHeight               = this.getAttribute("elementBumpHeight");
		this.elementLampHolderCableGapHeight = this.getAttribute("elementLampHolderCableGapHeight");
		this.elementLampHolderPosition       = this.getAttribute("elementLampHolderPosition");
		this.elementLampHolderGapPosition    = this.getAttribute("elementLampHolderGapPosition");

		this.elementBoxLength = 3.0; 
		this.elementBridgeLength = 5.0;
		if(this.elementBumpHeight<=0.0){
			this.elementBoxLength = 0.0;
			this.elementBridgeLength = 0.0;
		}
		this.p1x = this.getAttribute("p1x");
		this.p2x = this.getAttribute("p2x");
		this.p3x = this.getAttribute("p3x");
		this.p4x = this.getAttribute("p4x");
		this.p5x = this.getAttribute("p5x");
		this.p6x = this.getAttribute("p6x");
		this.p7x = this.getAttribute("p7x");
		this.p8x = this.getAttribute("p8x");

		this.p1y = this.getAttribute("p1y");
		this.p2y = this.getAttribute("p2y");
		this.p3y = this.getAttribute("p3y");
		this.p4y = this.getAttribute("p4y");
		this.p5y = this.getAttribute("p5y");
		this.p6y = this.getAttribute("p6y");
		this.p7y = this.getAttribute("p7y");
		this.p8y = this.getAttribute("p8y");

		this.p1hix = this.getAttribute("p1hix");
		this.p2hix = this.getAttribute("p2hix");
		this.p3hix = this.getAttribute("p3hix");
		this.p4hix = this.getAttribute("p4hix");
		this.p5hix = this.getAttribute("p5hix");
		this.p6hix = this.getAttribute("p6hix");
		this.p7hix = this.getAttribute("p7hix");
		this.p8hix = this.getAttribute("p8hix");

		this.p1hiy = this.getAttribute("p1hiy");
		this.p2hiy = this.getAttribute("p2hiy");
		this.p3hiy = this.getAttribute("p3hiy");
		this.p4hiy = this.getAttribute("p4hiy");
		this.p5hiy = this.getAttribute("p5hiy");
		this.p6hiy = this.getAttribute("p6hiy");
		this.p7hiy = this.getAttribute("p7hiy");
		this.p8hiy = this.getAttribute("p8hiy");

		this.p1hox = this.getAttribute("p1hox");
		this.p2hox = this.getAttribute("p2hox");
		this.p3hox = this.getAttribute("p3hox");
		this.p4hox = this.getAttribute("p4hox");
		this.p5hox = this.getAttribute("p5hox");
		this.p6hox = this.getAttribute("p6hox");
		this.p7hox = this.getAttribute("p7hox");
		this.p8hox = this.getAttribute("p8hox");

		this.p1hoy = this.getAttribute("p1hoy");
		this.p2hoy = this.getAttribute("p2hoy");
		this.p3hoy = this.getAttribute("p3hoy");
		this.p4hoy = this.getAttribute("p4hoy");
		this.p5hoy = this.getAttribute("p5hoy");
		this.p6hoy = this.getAttribute("p6hoy");
		this.p7hoy = this.getAttribute("p7hoy");
		this.p8hoy = this.getAttribute("p8hoy");
		

		this.designModel = this.createDesignModel();
		let viewModel = this.createViewModel();
		this.model.viewModel = viewModel;
		return this.model;
	}
	
	createDesignModel() {
		let designModel = new Object();
		
		designModel.createViewModelElementRingTop = function(){
			let designModelElementRingTop = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let ringElementTop = Utils.createRingElement(this.elementMaterialThickness,  this.topRingRadius,    this.topRingKerf,    this.elementBridgeLength, this.elementBoxLength, this.topRingWidth, this.generalCountElements, true, true);
			paperPath.path = ringElementTop;
			designModelElementRingTop.referenceElement = paperPath;
			return designModelElementRingTop;
		}.bind(this);

		designModel.createViewModelElementRingBottom = function(){
			let designModelElementRingBottom = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let ringElementBottom = Utils.createRingElement(this.elementMaterialThickness,  this.botRingRadius, this.botRingKerf, this.elementBridgeLength, this.elementBoxLength, this.botRingWidth, this.generalCountElements, true, true);
			paperPath.path = ringElementBottom;
			designModelElementRingBottom.referenceElement = paperPath;
			return designModelElementRingBottom;
		}.bind(this);

		designModel.createViewModelElementSide = function(viewModelElementTemplate){
			let viewModelElementSide = new ViewModelElement();
			if(viewModelElementTemplate===null || viewModelElementTemplate===undefined){
				let paperPath = new PaperPathModelElement();
				paperPath.path = this.createSideElement(this.topRingMaterialThickness, this.botRingMaterialThickness, this.elementMaterialThickness,  this.generalLampRadius, this.elementWidth/2.0, 5.0, 3.0, this.elementWidth, this.generalLampCableRadius, this.generalLampHolderRadius, this.botDiameterGap, this.topRingPosition, this.botRingPosition);
				viewModelElementSide.referenceElement = paperPath;
			} else {
				let paperPath = new PaperPathModelElement();
				paperPath.path = viewModelElementTemplate.referenceElement.path;
				viewModelElementSide.referenceElement = paperPath;
			}
			
			return viewModelElementSide;

		}.bind(this);
		
		return designModel;
	}

	createViewModel() {
		let view3DModel = new ViewModel();

		let viewModelElementTemplate = this.designModel.createViewModelElementSide();
		for(var idx = 0; idx<this.generalCountElements; idx++) {
			let sideElement = this.designModel.createViewModelElementSide(viewModelElementTemplate);
			sideElement.texture = "wooden-plank-texture.jpg";
			sideElement.materialThickness = this.elementMaterialThickness;
			sideElement.position3D = new Point(0.0, 0.0, 0.0);
			sideElement.rotation3D = new Vector(0.0, (idx)*(360.0/(this.generalCountElements)) + 90, 0.0);
			view3DModel.addElement(sideElement);
		}
		
		let ringElementTop = this.designModel.createViewModelElementRingTop();
		ringElementTop.texture = "wooden-plank-texture.jpg";
		ringElementTop.materialThickness = this.topRingMaterialThickness;
		ringElementTop.position3D = new Point(0.0, this.topRingPosition, 0.0);
		ringElementTop.rotation3D = new Vector(-90.0, 0.0, 0.0);
		view3DModel.addElement(ringElementTop);
		
		let ringElementBottom = this.designModel.createViewModelElementRingBottom();
		ringElementBottom.texture = "wooden-plank-texture.jpg";
		ringElementBottom.materialThickness = this.botRingMaterialThickness;
		ringElementBottom.position3D = new Point(0.0, this.botRingPosition, 0.0);
		ringElementBottom.rotation3D = new Vector(-90.0, 0.0, 0.0);
		view3DModel.addElement(ringElementBottom);

		

		view3DModel.assets = [
			{
				path: "../../assets/lightbulb.glb",
				position3D: new Point(0.0, this.elementLampHolderGapPosition, 0.0),
				rotation3D: new Vector(0.0, 0.0, 0.0)
			}
		]; 

		Utils.calculatePositions2D(view3DModel);
		
		return view3DModel;
	}
		
	createSideElement(
			topRingMaterialThickness,
			botRingMaterialThickness,
			elementMaterialThickness,
			radiusOfOuterCircle, //radius of outer circle
			heightOfLampHolderGap, //height of lamp gap
			b, //bridge length between outer cleft and small box
			boxLenth, //length of small box
			elementWidth, //width (outer - inner circle)
			diameterOfTopGap, //diameter top gap
			diameterOfLampHolderGap, //diameter lamp holder gap
			diameterOfBottomGap,  //diameter bottom gap
			h_t,//height of top ring
			h_b//height of bottom ring
			) {  
		
		let bobbleHeight =  this.elementBumpHeight;
		let maxWidth = 1000;
		let maxHeight = 1000;
		

		let p_1 = new paper.Point( this.p1x, this.p1y);
		let p_2 = new paper.Point( this.p2x, this.p2y);
		let p_3 = new paper.Point( this.p3x, this.p3y);		
		let p_4 = new paper.Point( this.p4x, this.p4y);
		let p_5 = new paper.Point( this.p5x, this.p5y);
		let p_6 = new paper.Point( this.p6x, this.p6y);
		let p_7 = new paper.Point( this.p7x, this.p7y);		
		let p_8 = new paper.Point( this.p8x, this.p8y);

		let h_1_i = new paper.Point(this.p1hix, this.p1hiy);
		let h_2_i = new paper.Point(this.p2hix, this.p2hiy);
		let h_3_i = new paper.Point(this.p3hix, this.p3hiy);		
		let h_4_i = new paper.Point(this.p4hix, this.p4hiy);
		let h_5_i = new paper.Point(this.p5hix, this.p5hiy);
		let h_6_i = new paper.Point(this.p6hix, this.p6hiy);
		let h_7_i = new paper.Point(this.p7hix, this.p7hiy);		
		let h_8_i = new paper.Point(this.p8hix, this.p8hiy);

		let h_1_o = new paper.Point(this.p1hox, this.p1hoy);
		let h_2_o = new paper.Point(this.p2hox, this.p2hoy);
		let h_3_o = new paper.Point(this.p3hox, this.p3hoy);		
		let h_4_o = new paper.Point(this.p4hox, this.p4hoy);
		let h_5_o = new paper.Point(this.p5hox, this.p5hoy);
		let h_6_o = new paper.Point(this.p6hox, this.p6hoy);
		let h_7_o = new paper.Point(this.p7hox, this.p7hoy);		
		let h_8_o = new paper.Point(this.p8hox, this.p8hoy);
		
		let outerCurve = new paper.Path();
		outerCurve.add(new paper.Segment(p_1, h_1_i, h_1_o));
		outerCurve.add(new paper.Segment(p_2, h_2_i, h_2_o));
		outerCurve.add(new paper.Segment(p_3, h_3_i, h_3_o));
		outerCurve.add(new paper.Segment(p_4, h_4_i, h_4_o));
		outerCurve.add(new paper.Segment(p_5, h_5_i, h_5_o));
		outerCurve.add(new paper.Segment(p_6, h_6_i, h_6_o));
		outerCurve.add(new paper.Segment(p_7, h_7_i, h_7_o));
		outerCurve.add(new paper.Segment(p_8, h_8_i, h_8_o));
		outerCurve.closed=true;
		

		let sideElement  = new paper.Path();
		sideElement.addSegments(outerCurve.segments);
		sideElement.closed = true;
		
		let sideElementBounds = sideElement.bounds;
		let sideElementMaxX = sideElementBounds.right;
		let sideElementMinY = sideElementBounds.bottom;


		maxWidth = sideElementMaxX;
		maxHeight = sideElementMinY;

		let lampHolder1 = new paper.Path();
		lampHolder1.add(new paper.Point(0,this.elementLampHolderPosition));
		lampHolder1.add(new paper.Point(0,this.elementLampHolderPosition+this.elementLampHolderCableGapHeight));
		lampHolder1.add(new paper.Point(maxWidth,this.elementLampHolderPosition+this.elementLampHolderCableGapHeight));
		lampHolder1.add(new paper.Point(maxWidth,this.elementLampHolderPosition));
		lampHolder1.closed = true;


		let topCrossingPointB = Utils.getCrossingPoint(sideElement, this.elementLampHolderPosition, true);
		let topCrossingPointA = Utils.getCrossingPoint(sideElement, this.elementLampHolderPosition+this.elementLampHolderCableGapHeight, true);

		let borderRight = sideElement.clone();
		let locA = borderRight.getNearestLocation(topCrossingPointA);
		let locB = borderRight.getNearestLocation(topCrossingPointB);
		borderRight.splitAt(locA);
		borderRight.splitAt(locB);

		borderRight.add(new paper.Point(0,this.elementLampHolderPosition));
		borderRight.add(new paper.Point(0,this.elementLampHolderPosition+this.elementLampHolderCableGapHeight));
		borderRight.closed = true;

		
		let lHolderWidth = this.generalLampHolderRadius;
		let lholderGap = new paper.Path();
		lholderGap.add(new paper.Point(0,-maxHeight));
		lholderGap.add(new paper.Point(0,this.elementLampHolderGapPosition));
		lholderGap.add(new paper.Point(lHolderWidth,this.elementLampHolderGapPosition));
		lholderGap.add(new paper.Point(lHolderWidth,-maxHeight));
		lholderGap.closed = true;
	

		let lCableWidth = this.generalLampCableRadius;
		let lhcableGap = new paper.Path();
		lhcableGap.add(new paper.Point(-maxWidth,-maxHeight));
		lhcableGap.add(new paper.Point(-maxWidth, maxHeight));
		lhcableGap.add(new paper.Point(lCableWidth,maxHeight));
		lhcableGap.add(new paper.Point(lCableWidth,-maxHeight));
		lhcableGap.closed = true;


		let topGapInfo = this.createGapForRingElement(sideElement, h_t, boxLenth, topRingMaterialThickness, b, bobbleHeight, maxWidth, false);
		let botGapInfo = this.createGapForRingElement(sideElement, h_b, boxLenth, botRingMaterialThickness, b, bobbleHeight, maxWidth, false);

		lampHolder1 = lampHolder1.intersect(borderRight)
		sideElement = sideElement.unite(lampHolder1);
		sideElement = sideElement.subtract(lholderGap);
		sideElement = sideElement.subtract(lhcableGap);

		if(topGapInfo!=null){
			sideElement = sideElement.subtract(topGapInfo.element);
			let topGapRect = topGapInfo.gapRect;
			let topMatRect = topGapInfo.materialRect;
			this.topRingWidth  = topGapRect.width + topMatRect.width;
			this.topRingRadius = topGapRect.x + topGapRect.width;
			this.topRingKerf   = topMatRect.width;
			this.topRingPosition    =  h_t;
		}


		if(botGapInfo!=null){
			sideElement = sideElement.subtract(botGapInfo.element);
			let botGapRect = botGapInfo.gapRect;
			let botMatRect = botGapInfo.materialRect;
			this.botRingWidth  = botGapRect.width + botMatRect.width;
			this.botRingRadius = botGapRect.x + botGapRect.width;
			this.botRingKerf   = botMatRect.width;
			this.botRingPosition =  h_b;
		}
		
		return sideElement;
	}

	createGapForRingElement(element, position, boxLenth, materialThickness, b, bobbleHeight, maxWidth, isLeftOpen) {

		let topCrossingPointRight = Utils.getCrossingPoint(element, position+materialThickness/2.0, true);
		let cenCrossingPointRight = Utils.getCrossingPoint(element, position,                       true);
		let botCrossingPointRight = Utils.getCrossingPoint(element, position-materialThickness/2.0, true);

		let topCrossingPointLeft = Utils.getCrossingPoint(element, position+materialThickness/2.0, false);
		let cenCrossingPointLeft = Utils.getCrossingPoint(element, position,                       false);
		let botCrossingPointLeft = Utils.getCrossingPoint(element, position-materialThickness/2.0, false);
		
		let cenElementWidth = cenCrossingPointRight.x - cenCrossingPointLeft.x;

		let minLeftX = Math.min(cenCrossingPointLeft.x, botCrossingPointLeft.x, topCrossingPointLeft.x);
		let maxRightX = Math.max(cenCrossingPointRight.x, botCrossingPointRight.x, topCrossingPointRight.x);

		let p_gap_center = new paper.Point(cenCrossingPointRight.x-(cenElementWidth/2.0),cenCrossingPointRight.y);

		let widthLeft  = Math.abs(p_gap_center.x - minLeftX);
		let widthRight = Math.abs(p_gap_center.x - maxRightX);
		
		let topGap1 = Utils.createGap(p_gap_center,
			boxLenth, 
			materialThickness,
			b,
			bobbleHeight,
			isLeftOpen,
			maxWidth);

			if(isLeftOpen){
				return {
					element: topGap1,
					gapRect:      new paper.Rectangle(new paper.Point(p_gap_center.x-widthLeft,p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthLeft, materialThickness)),
					materialRect: new paper.Rectangle(new paper.Point(p_gap_center.x,          p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthRight,materialThickness))
				}
			} else {
				return {
					element: topGap1,
					gapRect:       new paper.Rectangle(new paper.Point(p_gap_center.x,          p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthRight,materialThickness)),
					materialRect:  new paper.Rectangle(new paper.Point(p_gap_center.x-widthLeft,p_gap_center.y-(materialThickness/2.0)), new paper.Size(widthLeft,materialThickness))
				}
			}
	}

	
}

exports.LampModelCurve = LampModelCurve;