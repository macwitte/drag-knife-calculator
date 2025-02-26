class Point {

	constructor(x, y, z) {
		this._x = x;
		this._y = y;
		this._z = z;
	}
	
	get x() {
		return this._x;
	}

	set x(x) {
		this._x = x;
	}

	get y() {
		return this._y;
	}

	set y(y) {
		this._y = y;
	}

	get z() {
		return this._z;
	}

	set z(z) {
		this._z = z;
	}

}

class Vector {

	constructor(x, y, z) {
		this._x = x;
		this._y = y;
		this._z = z;
	}
	
	get x() {
		return this._x;
	}

	set x(x) {
		this._x = x;
	}

	get y() {
		return this._y;
	}

	set y(y) {
		this._y = y;
	}

	get z() {
		return this._z;
	}

	set z(z) {
		this._z = z;
	}

}



exports.Point = Point;
exports.Vector = Vector;
