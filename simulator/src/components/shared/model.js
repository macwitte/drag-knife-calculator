const {Point} = require('./data');

const paper = require('paper')

class DataModel {

    constructor(){
        this.textureCache = {};
		this.assetCache = {};
    }
	
	getModel() {
		return this.model;
	}

	setModel(model) {
		this.model = model;
	}

	getTextureCache() {
		return this.textureCache;
	}

	getAssetCache() {
		return this.assetCache;
	}
	
}

class Model {
		
	constructor() {
		this._viewModel = new ViewModel();
	}

	get viewModel() {
		return this._viewModel;
	}

	set viewModel(viewModel) {
		this._viewModel = viewModel;
	}	

	exportSVG(withViewboxScale, unit, flipY, scale) {
		withViewboxScale = withViewboxScale || 1.0;
		unit = unit || "mm";
		flipY = flipY || true;
		scale = scale || 1.0;
		let SVG_NAMESPACE_URI = "http://www.w3.org/2000/svg";
		let doc = window.document.createElementNS(SVG_NAMESPACE_URI, "svg");
		let svgRoot = doc.getRootNode();
		let layer = this._viewModel.paperLayer;
		layer.strokeWidth = 0.2;
		layer.strokeColor = '#000000';
		layer.fillColor = '#0000aa';
		
		if(flipY){//this is a hack to show the bounding rect in the preview
			let rect = new paper.Path.Rectangle(layer.bounds);
			rect.style = {
				fillColor: 'blue',
				strokeColor: 'black',
				strokeWidth: 1
			};
			rect.fillColor.alpha = 0.1;

			layer.addChild(rect);
		}

		layer.position.x = 0;
		layer.position.y = 0;
		layer.translate(new paper.Point(layer.bounds.width/2,layer.bounds.height/2));

		layer.position.x *= scale;
		layer.position.y *= scale;
		
		if(flipY){
			layer.scale(scale,-scale);
		} else {
			layer.scale(scale,scale);
		}
		let allWidth = layer.bounds.width;
		let allHeight = layer.bounds.height;
		let layerGroup = layer.exportSVG();
		svgRoot.appendChild(layerGroup);
		allWidth += 2*Math.abs(layer.bounds.left);
		allHeight += 2*Math.abs(layer.bounds.top);
		svgRoot.setAttribute("width", ""+allWidth+unit);
		svgRoot.setAttribute("height", ""+allHeight+unit);
		svgRoot.setAttribute("viewBox", "0 0 " + (withViewboxScale * allWidth) +" "+ (withViewboxScale * allHeight) );
		return doc;
	}
}

class ViewModel {

	constructor() {
		this._elements = [];
	}

	get paperLayer(){
		let layer = new paper.Layer();
		this._elements.forEach(function (e, index) {
			layer.addChild(e.paperGroup);
		});
		return layer;
	}

	addElement(element) {
		element.parent = this;
		this._elements.push(element);
	}
	
	get elements() {
		return this._elements;
	}	

}

class ViewModelElement {

	constructor() {
		this._materialThickness = 1.0;
		this._position2D = new paper.Point(0,0);
		this._position3D = new Point(0,0,0);
		this._mesh = null;
		this._referenceElement = null;
		this._color = "#FFFFFF";
		this._opacity = 1.0;
		this._transparent = false;
	}

	get paperGroup(){
		let group = new paper.Group(this.referenceElement.path.clone());
		group.fillRule = 'nonzero';
		group.fillColor = new paper.Color(0,0,0);
		group.translate(new paper.Point(this._position2D.x, this._position2D.y));
		return group;
	}

	get bounds(){
		return this.paperGroup.bounds;
	}

	set mesh(mesh){
		this._mesh = mesh;
	}
	
	get mesh() {
		return this._mesh;
	}

	get texture(){
		return this._texture;
	}

	set texture(texture){
		this._texture = texture;
	}

	get opacity(){
		return this._opacity;
	}

	set opacity(opacity){
		this._opacity = opacity;
	}

	get color(){
		return this._color;
	}

	set color(color){
		this._color = color;
	}

	get transparent(){
		return this._transparent;
	}

	set transparent(transparent){
		this._transparent = transparent;
	}

	get referenceElement() {
		return this._referenceElement;
	}

	set referenceElement(referenceElement) {
		referenceElement.parent = this;
		this._referenceElement = referenceElement;
	}
	
	get position2D() {
		return this._position2D;
	}

	set position2D(position2D) {
		this._position2D = position2D;
	}

	get position3D() {
		return this._position3D;
	}
	
	set position3D(position3D) {
		this._position3D = position3D;
	}
	
	set rotation3D(rotation3D) {
		this._rotation3D = rotation3D;
	}

	get rotation3D() {
		return this._rotation3D;
	}

	set materialThickness(materialThickness) {
		this._materialThickness = materialThickness;
	}

	get materialThickness() {
		return this._materialThickness;
	}
}

class PaperPathModelElement {
	
	constructor() {
		this._paperPath = null;
		this._parent = null;
	} 

	set path(paperPath){
		this._paperPath = paperPath;
	}
	
	get path() {
		if(Array.isArray(this._paperPath)){
			return paper.Group(this._paperPath);
		} else {
			return this._paperPath;
		}
	}

	set parent(parent){
		this._parent = parent;
	}
	
	get parent() {
		return this._parent;
	}
	
	get bounds(){
		if(Array.isArray(this._paperPath)){
			let grp = paper.Group(this._paperPath);
			return grp.bounds;
		} else {
			return this._paperPath.bounds;
		}
	}
}

exports.ViewModel = ViewModel;
exports.ViewModelElement = ViewModelElement;
exports.PaperPathModelElement = PaperPathModelElement;
exports.Model = Model;
exports.DataModel = DataModel;

