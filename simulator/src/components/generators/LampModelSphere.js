const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {Point}  = require('../shared/data')
const {Vector} = require('../shared/data')
const {Model}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const paper = require('paper')


class LampModelSphere {
	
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
		this.generalLampRadius               = this.getAttribute("generalLampRadius");
		this.generalCountElements            = this.getAttribute("generalCountElements");
		this.generalLampHolderRadius         = this.getAttribute("generalLampHolderRadius");
		this.generalLampCableRadius          = this.getAttribute("generalLampCableRadius");
		this.elementMaterialThickness        = this.getAttribute("elementMaterialThickness");
		this.elementBumpHeight               = this.getAttribute("elementBumpHeight");
		this.elementWidth                    = this.getAttribute("elementWidth");
		this.topRingPosition                 = this.getAttribute("topRingPosition");
		this.topRingMaterialThickness        = this.getAttribute("topRingMaterialThickness");
		this.botRingPosition                 = this.getAttribute("botRingPosition");
		this.botRingMaterialThickness        = this.getAttribute("botRingMaterialThickness");
		this.botDiameterGap                  = this.getAttribute("botDiameterGap");
		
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
			let ringElementTop = Utils.createRingElement(this.elementMaterialThickness,  this.topRingRadius,    this.topRingKerf,    5.0, 3.0, this.topRingWidth, this.generalCountElements, true);
			paperPath.path = ringElementTop;
			designModelElementRingTop.referenceElement = paperPath;
			return designModelElementRingTop;
		}.bind(this);

		designModel.createViewModelElementRingBottom = function(){
			let designModelElementRingBottom = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let ringElementBottom = Utils.createRingElement(this.elementMaterialThickness,  this.botRingRadius, this.botRingKerf, 5.0, 3.0, this.botRingWidth, this.generalCountElements, true);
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
		ringElementTop.position3D = new Point(0.0, this.topRingPositionCenter, 0.0);
		ringElementTop.rotation3D = new Vector(-90.0, 0.0, 0.0);
		view3DModel.addElement(ringElementTop);
		
		let ringElementBottom = this.designModel.createViewModelElementRingBottom();
		ringElementBottom.texture = "wooden-plank-texture.jpg";
		ringElementBottom.materialThickness = this.botRingMaterialThickness;
		ringElementBottom.position3D = new Point(0.0, this.botRingPositionCenter, 0.0);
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
		
                let radiusOfTopGap = diameterOfTopGap/2.0;
                let radiusOfBottomGap = diameterOfBottomGap/2.0;
                let radiusOfLampHolderGap = diameterOfLampHolderGap/2.0;
		
                let radiusOfInnerCircle = radiusOfOuterCircle-elementWidth;//radius of inner circle
		
                let h_o = Math.sqrt(radiusOfOuterCircle*radiusOfOuterCircle - radiusOfTopGap*radiusOfTopGap);
                let h_u = Math.sqrt(radiusOfOuterCircle*radiusOfOuterCircle - radiusOfBottomGap*radiusOfBottomGap);
		
                let h_i_o = Math.sqrt(radiusOfInnerCircle*radiusOfInnerCircle - radiusOfLampHolderGap*radiusOfLampHolderGap);
		
		//outer circle
		let p1 = new paper.Point(radiusOfTopGap, h_o);
		let p2 = new paper.Point(radiusOfBottomGap, - h_u);
		
		//lamp holder gap
		let p5 = new paper.Point(radiusOfLampHolderGap, h_i_o + heightOfLampHolderGap);
	
		//bottom gap
		let r_i_b = Math.sqrt(radiusOfInnerCircle*radiusOfInnerCircle - (radiusOfInnerCircle-h_b)*(radiusOfInnerCircle-h_b));
		let r_i_b_2 = Math.sqrt(radiusOfInnerCircle*radiusOfInnerCircle - (radiusOfInnerCircle-h_b-botRingMaterialThickness)*(radiusOfInnerCircle-h_b-botRingMaterialThickness));
		
		let r_o_b = Math.sqrt(radiusOfOuterCircle*radiusOfOuterCircle - (radiusOfInnerCircle-h_b)*(radiusOfInnerCircle-h_b));
		
		let p_bottom_gap_top_left =new paper.Point(r_i_b_2,    - (radiusOfInnerCircle-h_b)+botRingMaterialThickness);//links oben
		let p_outer_bottom_right = new paper.Point(r_o_b,      - (radiusOfInnerCircle-h_b));//aussen rechts unten
		let p_bottom_gap_bottom_left = new paper.Point(r_i_b,  - (radiusOfInnerCircle-h_b));//links unten
		
		let botRingWidth =  p_outer_bottom_right.x - p_bottom_gap_top_left.x;
		let cleftBottom = botRingWidth/2.0;
		
		let p_bottom_gap_bottom_right = new paper.Point(r_i_b_2+cleftBottom, - (radiusOfInnerCircle-h_b));//rechts unten
		let p_bottom_gap_top_right = new paper.Point(r_i_b_2+cleftBottom, - (radiusOfInnerCircle-h_b)+botRingMaterialThickness);//rechts oben
		
		//top gap
		let r_i_t = Math.sqrt(radiusOfInnerCircle*radiusOfInnerCircle - (radiusOfInnerCircle-h_t)*(radiusOfInnerCircle-h_t));
		let r_i_t_2 = Math.sqrt(radiusOfInnerCircle*radiusOfInnerCircle - (radiusOfInnerCircle-h_t-topRingMaterialThickness)*(radiusOfInnerCircle-h_t-topRingMaterialThickness));
		
		let r_o_t = Math.sqrt(radiusOfOuterCircle*radiusOfOuterCircle - (radiusOfInnerCircle-h_t)*(radiusOfInnerCircle-h_t));
		
		let p_outer_top_right = new paper.Point(r_o_t,      (radiusOfInnerCircle-h_t));//aussen rechts oben
		let p_top_gap_top_left = new paper.Point(r_i_t,     (radiusOfInnerCircle-h_t));//links oben
		let p_top_gap_bottom_left = new paper.Point(r_i_t_2,(radiusOfInnerCircle-h_t)-topRingMaterialThickness);//links unten
		
		let topRingWidth =  p_outer_top_right.x - p_top_gap_bottom_left.x;
		let cleftTop = topRingWidth/2.0;

		let p_top_gap_top_right = new paper.Point(r_i_t_2+cleftTop, (radiusOfInnerCircle-h_t));//rechts oben
			
		
		let outerCircle = new paper.Path.Circle(new paper.Point(), radiusOfOuterCircle);
		let innerCircle = new paper.Path.Circle(new paper.Point(), radiusOfInnerCircle);
		let ptFrom = new paper.Point(0,radiusOfOuterCircle + 5);
		let ptTo = new paper.Point(radiusOfOuterCircle + 5, -radiusOfOuterCircle - 5);
		let intersectionBox = new paper.Path.Rectangle(ptFrom,ptTo);
		
		let sideElementPath = outerCircle.subtract(innerCircle);
		sideElementPath = sideElementPath.intersect(intersectionBox);

		let p_top_gap_center_right = new paper.Point(p_top_gap_top_right.x,p_top_gap_top_right.y-topRingMaterialThickness/2.0);

		let p_bottom_gap_center_right = new paper.Point(p_bottom_gap_top_right.x,p_bottom_gap_top_right.y-topRingMaterialThickness/2.0);

		let bobbleHeight =  this.elementBumpHeight;
		let maxWidth = radiusOfOuterCircle+5;

		let topGap = Utils.createGap(p_top_gap_center_right,
			boxLenth, 
			topRingMaterialThickness, 
			b, 
			bobbleHeight, 
			true,
			maxWidth);
		sideElementPath = sideElementPath.subtract(topGap);

		let bottomGap = Utils.createGap(p_bottom_gap_center_right,
			boxLenth, 
			botRingMaterialThickness, 
			b, 
			bobbleHeight, 
			true,
			maxWidth);
		sideElementPath = sideElementPath.subtract(bottomGap);

		let ptCableGapFrom = new paper.Point(0.0,0.0);
		let ptCableGapTo  = new paper.Point(p1.x, radiusOfOuterCircle+5);
		let intersectionBoxCableGap = new paper.Path.Rectangle(ptCableGapFrom, ptCableGapTo);
		sideElementPath = sideElementPath.subtract(intersectionBoxCableGap);

		let ptBottomGapFrom = new paper.Point(0.0,0.0);
		let ptBottomGapTo  = new paper.Point(p2.x, -radiusOfOuterCircle-5);
		let intersectionBoxBottomGap = new paper.Path.Rectangle(ptBottomGapFrom, ptBottomGapTo);
		sideElementPath = sideElementPath.subtract(intersectionBoxBottomGap);

		let ptLampholderGapFrom = new paper.Point(0.0,0.0);
		let ptLampholderGapTo  = new paper.Point(p5.x, p5.y);
		let intersectionBoxLampholderGap = new paper.Path.Rectangle(ptLampholderGapFrom, ptLampholderGapTo);
		sideElementPath = sideElementPath.subtract(intersectionBoxLampholderGap);
		

		this.topRingRadius = p_outer_top_right.x;
		this.topRingWidth =  p_outer_top_right.x - p_top_gap_top_left.x;
		this.botRingWidth =  p_outer_bottom_right.x - p_bottom_gap_bottom_left.x;
		this.botRingRadius = p_outer_bottom_right.x;
		this.topRingKerf = p_outer_top_right.x - p_top_gap_top_right.x;
		this.botRingKerf = p_outer_bottom_right.x - p_bottom_gap_bottom_right.x;
		
		this.topRingPositionCenter =  p_top_gap_top_left.y-topRingMaterialThickness/2.0;
		this.botRingPositionCenter =  p_bottom_gap_top_left.y-botRingMaterialThickness/2.0;

		this.elementLampHolderGapPosition = p5.y;

		return sideElementPath;
	}
	
}

exports.LampModelSphere = LampModelSphere;