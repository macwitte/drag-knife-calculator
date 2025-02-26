const {ViewModel}  = require('../shared/model')
const {ViewModelElement}  = require('../shared/model')
const {Point}  = require('../shared/data')
const {Vector} = require('../shared/data')
const {Model}  = require('../shared/model')
const {PaperPathModelElement}  = require('../shared/model')
const paper = require('paper')
const {Utils}  = require('../shared/utils')
const fs = require('fs');

class AutomaticGapTest {
	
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

		this.a_config = {};
		this.b_config = {};

		this.a_config.thickness = this.getAttribute("a_thickness");
		this.a_config.size = this.getAttribute("a_size");
		this.a_config.rot_x = this.getAttribute("a_rot_x");
		this.a_config.rot_y = this.getAttribute("a_rot_y");
		this.a_config.rot_z = this.getAttribute("a_rot_z");
		this.a_config.mov_x = this.getAttribute("a_mov_x");
		this.a_config.mov_y = this.getAttribute("a_mov_y");
		this.a_config.mov_z = this.getAttribute("a_mov_z");

		this.b_config.thickness = this.getAttribute("b_thickness");
		this.b_config.size = this.getAttribute("b_size");
		this.b_config.rot_x = this.getAttribute("b_rot_x");
		this.b_config.rot_y = this.getAttribute("b_rot_y");
		this.b_config.rot_z = this.getAttribute("b_rot_z");
		this.b_config.mov_x = this.getAttribute("b_mov_x");
		this.b_config.mov_y = this.getAttribute("b_mov_y");
		this.b_config.mov_z = this.getAttribute("b_mov_z");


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


		let sideElement = this.designModel.createObjects(this.a_config.size);
		sideElement.texture = "wooden-plank-texture.jpg";
		sideElement.materialThickness = this.a_config.thickness;
		sideElement.position3D = new Point(this.a_config.mov_x, this.a_config.mov_y, this.a_config.mov_z);
		sideElement.rotation3D = new Vector(this.a_config.rot_x, this.a_config.rot_y, this.a_config.rot_z);
		view3DModel.addElement(sideElement);
		
		sideElement = this.designModel.createObjects(this.b_config.size);
		sideElement.texture = "wooden-plank-texture.jpg";
		sideElement.materialThickness = this.b_config.thickness;
		sideElement.position3D = new Point(this.b_config.mov_x, this.b_config.mov_y, this.b_config.mov_z);
		sideElement.rotation3D = new Vector(this.b_config.rot_x, this.b_config.rot_y, this.b_config.rot_z);
		view3DModel.addElement(sideElement);

		// sideElement = this.designModel.createObjects(this.b_config.size);
		// sideElement.texture = "wooden-plank-texture.jpg";
		// sideElement.materialThickness = this.b_config.thickness;
		// sideElement.position3D = new Point(this.b_config.mov_x, this.b_config.mov_y, this.b_config.mov_z);
		// sideElement.rotation3D = new Vector(this.b_config.rot_x, this.b_config.rot_y+90, this.b_config.rot_z);
		// view3DModel.addElement(sideElement);
		

		
		view3DModel.assets = [];

		Utils.calculateIntersectionGaps(view3DModel);
		Utils.calculatePositions2D(view3DModel);

		return view3DModel;
	}
		
	createObject(
			size
			) {  
		let result = new paper.Path.Rectangle(new paper.Point(-size/2,-size/2), new paper.Size(size,size));
		return result;
	}

}

exports.AutomaticGapTest = AutomaticGapTest;