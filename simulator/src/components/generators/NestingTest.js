const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {Point}  = require('../shared/data')
const {Vector} = require('../shared/data')
const {Model}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const paper = require('paper')
const {Utils}  = require('../shared/utils')
const fs = require('fs');

class NestingTest {
	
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

		this.designModel = this.createDesignModel();
		let viewModel = this.createViewModel();
		this.model.viewModel = viewModel;
		return this.model;
	}
	
	createDesignModel() {
		let designModel = new Object();
		
		designModel.createObjects = function(size){
			let designModelElement = new ViewModelElement();
			let paperPath = new PaperPathModelElement();
			paperPath.path = this.createObject(size);
			designModelElement.referenceElement = paperPath;
			return designModelElement;
		}.bind(this);
		
		
		return designModel;
	}

	createViewModel() {
		let view3DModel = new ViewModel();


		let countElements = 40;
		for(var idx = 0; idx<countElements; idx++) {
			let sideElement = this.designModel.createObjects(countElements*2 - idx*2);
			sideElement.texture = "wooden-plank-texture.jpg";;
			sideElement.materialThickness = 5;
			sideElement.position3D = new Point(0.0, 0.0, 0.0);
			sideElement.rotation3D = new Vector(0, (idx*2)+idx*(360.0/countElements) + 90, 0.0);
			view3DModel.addElement(sideElement);
		}
		
		
		view3DModel.assets = [];

		Utils.calculatePositions2D(view3DModel);

		return view3DModel;
	}
		
	createObject(
			size
			) {  
		let result = new paper.Path.Rectangle(new paper.Point(size,size), new paper.Size(size,size));
		return result;
	}

}

exports.NestingTest = NestingTest;