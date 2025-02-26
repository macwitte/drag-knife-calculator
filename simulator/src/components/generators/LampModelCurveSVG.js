const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {Point}  = require('../shared/data')
const {Vector} = require('../shared/data')
const {Model}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const paper = require('paper')
const {Utils}  = require('../shared/utils')
const fs = require('fs');
const { PaperOffset } = require('paperjs-offset')

const ipcRenderer = require('electron').ipcRenderer


class LampModelCurveSVG {
	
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

	
	setAttribute(data, key, val){
		let array = data.modelData;
		for(var idx =0;idx<array.length;idx++) {
			let v = array[idx];
			if(v['name'] == key){
				v['value'] = val;
				break;
			}
		}
	}

	//this function is called from button within config settings
	static configButtonLoadSVG = function(objectDataModel){
		this.objectDataModel = objectDataModel;
		let inputData = {
			title: "Load SVG file",
  			filename: "",
		 	defaultPath: objectDataModel.svgImportPath,
  			buttonLabel: "Load SVG",
  			extension: "svg",
  			filetype: "Scalable Vector Graphics"
		}
		return ipcRenderer.invoke('openLoadFileDialog', inputData).then(data => {
			if(!data.canceled){     
			  let file = data.filePaths[0];
			  objectDataModel.svgImportPath = file;
			  let fileContent = fs.readFileSync(file);
			  var encodedData = btoa(fileContent);
			  setAttribute(objectDataModel, "elementSVGData", encodedData);
			  setAttribute(objectDataModel, "loadSVG", Utils.getFilename(file));
			  
			}
		});
		
	}

	createModel(objectDataModel) {
		paper.setup();
		this.objectDataModel = objectDataModel;
		this.model = new Model();
		
		this.generalLampScale            = this.getAttribute("generalLampScale");
		this.generalCountElements        = this.getAttribute("generalCountElements");
		this.generalShowLampModel        = this.getAttribute("generalShowLampModel");
		this.generalLampHolderRadius     = this.getAttribute("generalLampHolderRadius");
		this.generalLampCableRadius      = this.getAttribute("generalLampCableRadius");
		
		this.topRingPosition             = this.getAttribute("topRingPosition");
		this.topRingTexture              = this.getAttribute("topRingTexture");
		this.topRingOpacity              = this.getAttribute("topRingOpacity");
		this.topRingColor                = this.getAttribute("topRingColor");
		this.topRingMaterialThickness    = this.getAttribute("topRingMaterialThickness");
		this.topRingGapInside            = this.getAttribute("topRingInnerGap");
		this.topRingCutInner             = !this.getAttribute("topRingEnableLampholderStructure");
		this.topInnerCircleWidth         = this.getAttribute("topRingInnerWidth");
		this.topOuterCircleWidth         = this.getAttribute("topRingOuterWidth");
		this.topRingInnerSideRadiusLeft  = this.getAttribute("topRingInnerSideRadiusLeft");
		this.topRingInnerSideRadiusRight = this.getAttribute("topRingInnerSideRadiusRight");
		this.topRingCountHoles           = this.getAttribute("topRingCountHoles");
		this.topRingCableGapWidth        = this.getAttribute("topRingCableGapWidth");
		this.topRingGapDegree            = this.getAttribute("topRingGapDegree");
		this.topRingAddInnerWidth        = this.getAttribute("topRingAddInnerWidth");
		this.topRingAddOuterWidth        = this.getAttribute("topRingAddOuterWidth");

		this.botRingPosition             = this.getAttribute("botRingPosition");
		this.botRingTexture              = this.getAttribute("botRingTexture");
		this.botRingOpacity              = this.getAttribute("botRingOpacity");
		this.botRingColor                = this.getAttribute("botRingColor");
		this.botRingMaterialThickness    = this.getAttribute("botRingMaterialThickness");
		this.botRingGapInside            = this.getAttribute("botRingInnerGap");
		this.botRingCount                = this.getAttribute("botRingCount");
		this.botRingAddInnerWidth        = this.getAttribute("botRingAddInnerWidth");
		this.botRingAddOuterWidth        = this.getAttribute("botRingAddOuterWidth");

		this.elementMaterialThickness    = this.getAttribute("elementMaterialThickness");
		this.elementTexture              = this.getAttribute("elementTexture");
		this.elementOpacity              = this.getAttribute("elementOpacity");
		this.elementColor                = this.getAttribute("elementColor");
		this.elementBumpHeight           = this.getAttribute("elementBumpHeight");
		this.elementLampHolderPosition   = this.getAttribute("elementLampHolderPosition");
		this.elementLampHolderTopWidth   = this.getAttribute("elementLampHolderTopWidth");
		this.elementLampHolderBotWidth   = this.getAttribute("elementLampHolderBotWidth");
		this.elementSVGData              = this.getAttribute("elementSVGData");
		this.elementOffset               = this.getAttribute("elementOffset");
		this.elementScaleHight           = this.getAttribute("elementScaleHight");
		this.elementMoveHorizontal       = this.getAttribute("elementMoveHorizontal");
	
		if(this.elementSVGData){
			this.elementSVGData = atob(this.elementSVGData);
		}

		this.elementBoxLength = 3.0; 
		this.elementBridgeLength = 5.0;
		if(this.elementBumpHeight<=0.0){
			this.elementBoxLength = 0.0;
			this.elementBridgeLength = 0.0;
		}

		this.topRingGapDegree /= 2.0;
		this.topRingInnerCircleRadius    = this.generalLampCableRadius;
	   	this.topRingMiddleCircleRadius   = this.generalLampRadius-this.topOuterCircleWidth;
	   	this.topRingMiddleInnerRadius    = this.topRingInnerCircleRadius+this.topInnerCircleWidth;
		this.topRingInnerSideRadiusLeft  = this.topRingInnerSideRadiusLeft;
		this.topRingInnerSideRadiusRight = this.topRingInnerSideRadiusRight;		

		
		this.sideGapInfo = [];
		this.scaleFactor = 1.0;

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

			let result = this.sideGapInfo[0].result;

			let addInnerWidth = this.topRingAddInnerWidth;
			let addOuterWidth = this.topRingAddOuterWidth;
			let addToKerf;
			if(this.topRingGapInside){
				addToKerf = addInnerWidth;
			} else {
				addToKerf = addOuterWidth;
			}
			let ringElementTop = Utils.createRingElement(
				this.elementMaterialThickness,  
				result.radius+addOuterWidth,
				result.kerf+addToKerf,    
				this.elementBridgeLength, 
				this.elementBoxLength, 
				result.width+addOuterWidth+addInnerWidth,
				this.generalCountElements, 
				this.topRingCutInner, 
				this.topRingGapInside,
				this.topRingInnerCircleRadius,
				this.topRingMiddleInnerRadius,
				this.topRingInnerSideRadiusLeft,
				this.topRingInnerSideRadiusRight,
				this.topRingCableGapWidth,
				this.topRingCountHoles,
				this.topRingGapDegree
				);

			paperPath.path = ringElementTop;
			designModelElementRingTop.referenceElement = paperPath;
			return designModelElementRingTop;
		}.bind(this);

		designModel.createViewModelElementRingBottom = function(gapInfo){
			let designModelElementRingBottom = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			let result = gapInfo.result;
			let addInnerWidth = this.botRingAddInnerWidth;
			let addOuterWidth = this.botRingAddOuterWidth;
			let addToKerf;
			if(this.botRingGapInside){
				addToKerf = addInnerWidth;
			} else {
				addToKerf = addOuterWidth;
			}
			let ringElementBottom = Utils.createRingElement(
				this.elementMaterialThickness,  
				result.radius+addOuterWidth,
				result.kerf+addToKerf,    
				this.elementBridgeLength, 
				this.elementBoxLength, 
				result.width+addOuterWidth+addInnerWidth,
				this.generalCountElements, 
				true, 
				this.botRingGapInside);
			paperPath.path = ringElementBottom;
			designModelElementRingBottom.referenceElement = paperPath;
			return designModelElementRingBottom;
		}.bind(this);

		designModel.createViewModelElementSide = function(viewModelElementTemplate){
			let viewModelElementSide = new ViewModelElement();
			if(viewModelElementTemplate===null || viewModelElementTemplate===undefined){
				let paperPath = new PaperPathModelElement();
				paperPath.path = this.createSideElement(this.topRingMaterialThickness, this.botRingMaterialThickness, this.elementBridgeLength, this.elementBoxLength, this.topRingPosition, this.botRingPosition);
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
			sideElement.texture = this.elementTexture;
			sideElement.opacity = this.elementOpacity;
			sideElement.color = this.elementColor;
			sideElement.materialThickness = this.elementMaterialThickness;
			sideElement.position3D = new Point(0.0, 0.0, 0.0);
			sideElement.rotation3D = new Vector(0.0, (idx)*(360.0/(this.generalCountElements)) + 90, 0.0);
			view3DModel.addElement(sideElement);
		}
		
		if(this.sideGapInfo.length>0){
			if(this.sideGapInfo[0].result!==null){
				let result = this.sideGapInfo[0].result;
				let ringElementTop = this.designModel.createViewModelElementRingTop();
				ringElementTop.texture = this.topRingTexture;
				ringElementTop.opacity = this.topRingOpacity;
				ringElementTop.color = this.topRingColor;
				ringElementTop.materialThickness = this.topRingMaterialThickness;
				ringElementTop.position3D = new Point(0.0, result.positionY, 0.0);
				ringElementTop.rotation3D = new Vector(-90.0, 0.0, 0.0);
				view3DModel.addElement(ringElementTop);
			}
		}
		
		if(this.sideGapInfo.length>1){
			for(var idx = 1; idx<this.sideGapInfo.length; idx++) {
				let gapInfo = this.sideGapInfo[idx];
				let result = gapInfo.result;
				let ringElementBottom = this.designModel.createViewModelElementRingBottom(gapInfo);
				ringElementBottom.texture = this.botRingTexture;
				ringElementBottom.opacity = this.botRingOpacity;
				ringElementBottom.color = this.botRingColor;
				ringElementBottom.materialThickness = this.botRingMaterialThickness;
				ringElementBottom.position3D = new Point(0.0, result.positionY, 0.0);
				ringElementBottom.rotation3D = new Vector(-90.0, 0.0, 0.0);
				view3DModel.addElement(ringElementBottom);
			}
		}
		
		if(this.generalShowLampModel===true){
			view3DModel.assets = [
				{
					path: "../../assets/lightbulb.glb",
					position3D: new Point(0.0, this.elementLampHolderPosition, 0.0),
					rotation3D: new Vector(0.0, 0.0, 0.0)
				}
			]; 
		} else {
			view3DModel.assets = [];
		}

		Utils.calculatePositions2D(view3DModel);

		return view3DModel;
	}
		
	createSideElement(
			topRingMaterialThickness,
			botRingMaterialThickness,
			b, //bridge length between outer cleft and small box
			boxLength, //length of small box
			h_t,//height of top ring
			h_b//height of bottom ring
			) {  
		
		let bobbleHeight =  this.elementBumpHeight;

		let sideElement = null;
		if(this.elementSVGData){
			sideElement = this.loadSvgSideElement(this.elementSVGData);
		} 
		if(!sideElement){
			sideElement = this.loadSvgSideElement(this.objectDataModel.svgImportPath);
		}
		if(!sideElement){
			let filename = Utils.getFilename(this.objectDataModel.svgImportPath);
			let file = __dirname + "/../../../assets/paths/" + filename;
			sideElement = this.loadSvgSideElement(file);
		}
		

		if(this.elementOffset>0 || this.elementOffset<0){
			sideElement = PaperOffset.offset(
				sideElement,
				this.elementOffset,
				{ 
					cap: 'round',
					join: 'bevel'
				}
			);
		}

		//translate X
		if(Math.abs(this.elementMoveHorizontal)>=0.1){
			sideElement.position.x += this.elementMoveHorizontal;
		}

		//flip Y
		sideElement.scale(1.0,-1.0);

		//scale side element
		this.scaleFactor = this.generalLampScale / 100.0;
		sideElement.position.y = 0.0;

		sideElement.scale(this.scaleFactor,this.scaleFactor, new paper.Point(0.0, 0.0));

		//scale ring positions
		this.topRingPosition *= this.scaleFactor;
		this.botRingPosition *= this.scaleFactor;
		h_t *= this.scaleFactor;
		h_b *= this.scaleFactor;
		this.elementLampHolderPosition *= this.scaleFactor;
		this.elementLampHolderTopWidth  *= this.scaleFactor;
		this.elementLampHolderBotWidth  *= this.scaleFactor;

		if(Math.abs(this.elementScaleHight-100)>=1){
			let scaleVertical = this.elementScaleHight/100.0
			sideElement.scale(1.0,scaleVertical);
			this.topRingPosition *= scaleVertical;
			this.botRingPosition *= scaleVertical;
			h_t *= scaleVertical;
			h_b *= scaleVertical;
			this.elementLampHolderPosition *= scaleVertical;
			this.elementLampHolderTopWidth  *= scaleVertical;
			this.elementLampHolderBotWidth  *= scaleVertical;
		}

		sideElement = this.createMaterialGapInCenter(sideElement);		

		sideElement = this.createRingGaps(sideElement, h_t, h_b, boxLength, topRingMaterialThickness, botRingMaterialThickness, b, bobbleHeight, true);

		sideElement = this.createLampHolderBridge(sideElement);

		sideElement = this.createRingGaps(sideElement, h_t, h_b, boxLength, topRingMaterialThickness, botRingMaterialThickness, b, bobbleHeight, false);

		sideElement = this.createMaterialGapInCenter(sideElement);
		
		return sideElement;
	}

	loadSvgSideElement(data){

		let sideElement = Utils.loadPathFromSVG(data);
		if(!sideElement){
			let path = __dirname + "/../../../assets/paths/" + data;
			sideElement = Utils.loadPathFromSVG(path);
		}
		return sideElement;
	}


	createRingGaps(sideElement, h_t, h_b, boxLength, topRingMaterialThickness, botRingMaterialThickness, b, bobbleHeight, doCalculate){
		let sideElementBounds = sideElement.bounds;
		let sideElementMaxX = sideElementBounds.right;
		let sideElementMinY = sideElementBounds.bottom;
		let sideElementMaxY = sideElementBounds.top;
		let maxWidth = sideElementMaxX;
		let maxHeight = sideElementMinY;

		
		if(doCalculate){
			h_t = Math.min(h_t, sideElementMinY - 2.0*topRingMaterialThickness);
			h_b = Math.min(h_b, -1*(sideElementMaxY + 2.0*botRingMaterialThickness));
			
			let topGapInfo = this.createGapForRingElement(sideElement, h_t, boxLength, topRingMaterialThickness, b, bobbleHeight, maxWidth, !this.topRingGapInside);
			if(topGapInfo){
			topGapInfo.data = {
					position:h_t,
					ringMaterialThickness: topRingMaterialThickness,
					isLeftOpen:!this.topRingGapInside
				};
				this.sideGapInfo.push(topGapInfo);
			}

			let positionOffset = (h_t + h_b)/this.botRingCount;

			for(let idx=0;idx<this.botRingCount;idx++){
				let posY = 	-h_b + idx*positionOffset;
				let botGapInfo = this.createGapForRingElement(sideElement, posY, boxLength, botRingMaterialThickness, b, bobbleHeight, maxWidth, !this.botRingGapInside);
				if(botGapInfo){
					botGapInfo.data = {
						position:posY,
						ringMaterialThickness: botRingMaterialThickness,
						isLeftOpen:!this.botRingGapInside
					};
					this.sideGapInfo.push(botGapInfo);
				}
			}
			
		} else {
			for(let idx=0;idx<this.sideGapInfo.length;idx++){
				let gapInfo = this.sideGapInfo[idx];
				let position = gapInfo.data.position;
				let ringMaterialThickness = gapInfo.data.ringMaterialThickness;
				let isLeftOpen = gapInfo.data.isLeftOpen;

				let result = this.createSideElementGap(sideElement, gapInfo, position, ringMaterialThickness, isLeftOpen);
				gapInfo.result = result;
				if(result!=null){
					sideElement= result.element;
				}
			}
			
		}
		
		return sideElement;
	}

	createMaterialGapInCenter(sideElement){
		let sideElementBounds = sideElement.bounds;
		//remove material from center of lamp to avoid intersection of side elements
		let alpha = 2.0*Math.PI/this.generalCountElements;
		let r = this.elementMaterialThickness/2.0/Math.sin(alpha/2.0);
		let materialGap  = new paper.Path();
		materialGap.add(new paper.Point(r,                        sideElementBounds.top-1));
		materialGap.add(new paper.Point(sideElementBounds.right+1,sideElementBounds.top-1));
		materialGap.add(new paper.Point(sideElementBounds.right+1,sideElementBounds.bottom+1));
		materialGap.add(new paper.Point(r                        ,sideElementBounds.bottom+1));
		materialGap.closed = true;
		sideElement = sideElement.intersect(materialGap);

		//remove material from center of lamp to fit lamp cable
		let lhcableGap = new paper.Path();
		lhcableGap.add(new paper.Point(0,                    sideElementBounds.top-1));
		lhcableGap.add(new paper.Point(this.generalLampCableRadius, sideElementBounds.top-1));
		lhcableGap.add(new paper.Point(this.generalLampCableRadius, sideElementBounds.bottom+1));
		lhcableGap.add(new paper.Point(0,                    sideElementBounds.bottom+1));
		lhcableGap.closed = true;
		
		//remove material from center of lamp to fit lamp holder
		let lholderGap = new paper.Path();
		lholderGap.add(new paper.Point(0,                    this.elementLampHolderPosition));
		lholderGap.add(new paper.Point(this.generalLampHolderRadius,this.elementLampHolderPosition));
		lholderGap.add(new paper.Point(this.generalLampHolderRadius,sideElementBounds.top-1));
		lholderGap.add(new paper.Point(0,                    sideElementBounds.top-1));
		lholderGap.closed = true;
		lholderGap = lholderGap.unite(lhcableGap);
		sideElement = sideElement.subtract(lholderGap);
		return sideElement;
	}

	createSideElementGap(sideElement, gapInfo, gapPositionY, materialThickness, isGapLeft){
		//add border around gap
		let clone = sideElement.clone({deep:true});
		if(clone instanceof paper.CompoundPath){
			clone = clone.children[0].clone({deep:true});
		} else {
			clone = sideElement.clone({deep:true});
		}

		let minX = clone.bounds.left  - 10;
		let maxX = clone.bounds.right + 10;

		let gapRect = gapInfo.gapRect;
		let matRect = gapInfo.materialRect;

		let rectAround = new paper.Path.Rectangle(new paper.Point(minX, gapRect.bottom+materialThickness), new paper.Point(maxX, gapRect.top-materialThickness));
		rectAround = clone.intersect(rectAround);
		sideElement = sideElement.unite(rectAround)	;

		//-------------------

		sideElement = sideElement.subtract(gapInfo.element);
		//remove orphaned children from side element
		if(sideElement.children!=null && sideElement.children.length>1) {
			for(let idx = 1; idx<sideElement.children.length;idx++) {
				let child = sideElement.children[idx];
				if(child.isClockwise()){
					sideElement.removeChildren(idx,idx+1);
				}
			}
		}
		

		if(isGapLeft){
			return {
				element:sideElement,
				width:gapRect.width + matRect.width,
				radius:gapRect.right + matRect.width,
				kerf:matRect.width,
				positionY:gapPositionY
			}
		} else {
			return {
				element:sideElement,
				width:gapRect.width + matRect.width,
				radius:gapRect.x + gapRect.width,
				kerf:matRect.width,
				positionY:gapPositionY
			}
		}
		
	}

	createLampHolderBridge(sideElement){

		this.elementLampHolderPosition = Math.min(this.elementLampHolderPosition, sideElement.bounds.bottom - this.elementLampHolderTopWidth - 1);
		this.elementLampHolderPosition = Math.max(this.elementLampHolderPosition, sideElement.bounds.top    + this.elementLampHolderBotWidth   + 1);

		this.elementLampHolderTopWidth = Math.min(this.elementLampHolderTopWidth, sideElement.bounds.bottom - this.elementLampHolderPosition);
		this.elementLampHolderBotWidth   = Math.min(this.elementLampHolderBotWidth,   this.elementLampHolderPosition - sideElement.bounds.top);		

		//now calculate special holder if height is set
		if(this.elementLampHolderTopWidth>0){
			let clone = sideElement.clone({deep:true});
			if(clone instanceof paper.CompoundPath){
				clone = clone.children[0].clone({deep:true});
			} else {
				clone = sideElement.clone({deep:true});
			}
			
			//-> mehr y = höher
			//-> mehr height = Ausdehnung nach oben
			//-> top und bottom sind invertiert. bottom = 110; top=90

			let materialTopY = this.elementLampHolderPosition + this.elementLampHolderTopWidth;

			let topCrossingPointA    = Utils.getCrossingPoint(clone, this.elementLampHolderPosition, false);
			let topCrossingPointB    = Utils.getCrossingPoint(clone, materialTopY, false);

			let locA = clone.getLocationOf(topCrossingPointA);
			clone.splitAt(locA);
			let locB = clone.getLocationOf(topCrossingPointB);
			clone.splitAt(locB);
			clone.firstSegment.handleIn = new paper.Point(0,0);
			clone.lastSegment.handleOut = new paper.Point(0,0);
			clone.lineTo(new paper.Point(this.generalLampCableRadius,materialTopY));
			clone.lineTo(new paper.Point(this.generalLampCableRadius,this.elementLampHolderPosition));
			clone.closed = true;
			//clone.translate(new paper.Point(0.2,0));
			let newSide = sideElement.unite(clone);
			if(sideElement instanceof paper.CompoundPath){
					for(let idx=1;idx<sideElement.children.length;idx++){
					newSide = newSide.subtract(sideElement.children[idx]);
				}
			}
			sideElement = newSide;
		}

		if(this.elementLampHolderBotWidth>0){
			let clone = sideElement.clone({deep:true});
			if(clone instanceof paper.CompoundPath){
				clone = clone.children[0].clone({deep:true});
			} else {
				clone = sideElement.clone({deep:true});
			}

			let materialBottomY = this.elementLampHolderPosition - this.elementLampHolderBotWidth;

			let topCrossingPointA    = Utils.getCrossingPoint(clone, materialBottomY, false);
			let topCrossingPointB    = Utils.getCrossingPoint(clone, this.elementLampHolderPosition, false);
			let locA = clone.getLocationOf(topCrossingPointA);
			clone.splitAt(locA);
			let locB = clone.getLocationOf(topCrossingPointB);
			clone.splitAt(locB);
			clone.firstSegment.handleIn = new paper.Point(0,0);
			clone.lastSegment.handleOut = new paper.Point(0,0);
			clone.lineTo(new paper.Point(this.generalLampHolderRadius,this.elementLampHolderPosition));
			clone.lineTo(new paper.Point(this.generalLampHolderRadius,materialBottomY));
			clone.closed = true;
			let newSide = sideElement.unite(clone);
			if(sideElement instanceof paper.CompoundPath){
					for(let idx=1;idx<sideElement.children.length;idx++){
					newSide = newSide.subtract(sideElement.children[idx]);
				}
			}
			sideElement = newSide;
		}
		return sideElement;
	}

	createGapForRingElement(element, position, boxLength, materialThickness, b, bobbleHeight, maxWidth, isLeftOpen) {

		let topBorderCrossingPointRight = Utils.getCrossingPoint(element, position+materialThickness/2.0 + materialThickness, true);
		let topCrossingPointRight       = Utils.getCrossingPoint(element, position+materialThickness/2.0, true);
		let cenCrossingPointRight       = Utils.getCrossingPoint(element, position,                       true);
		let botCrossingPointRight       = Utils.getCrossingPoint(element, position-materialThickness/2.0, true);
		let botBorderCrossingPointRight = Utils.getCrossingPoint(element, position-materialThickness/2.0 - materialThickness, true);

		let topBorderCrossingPointLeft  = Utils.getCrossingPoint(element, position+materialThickness/2.0 + materialThickness, false);
		let topCrossingPointLeft        = Utils.getCrossingPoint(element, position+materialThickness/2.0, false);
		let cenCrossingPointLeft        = Utils.getCrossingPoint(element, position,                       false);
		let botCrossingPointLeft        = Utils.getCrossingPoint(element, position-materialThickness/2.0, false);
		let botBorderCrossingPointLeft  = Utils.getCrossingPoint(element, position-materialThickness/2.0 - materialThickness, false);
		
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

	
}

exports.LampModelCurveSVG = LampModelCurveSVG;