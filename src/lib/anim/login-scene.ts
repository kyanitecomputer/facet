/**
 * login-scene — the optional animated backdrop for the login art panel.
 *
 * Rendered with three.js's SVGRenderer rather than WebGL: the output is plain
 * vector DOM, needs no large mesh/texture assets, degrades where WebGL is
 * blocked, and lets Vite tree-shake the WebGL renderer out of this lazily
 * imported chunk.
 *
 * This module is only ever reached through a dynamic import behind the
 * `shouldAnimateArt` gate, so `three` never enters the main login bundle.
 *
 * The subject is the Milk-V Vega switch, drawn as a thin 3D wireframe (glowing
 * line art, à la a router topology diagram) in a deep blue: a chassis with
 * rack ears and a front panel of SFP/RJ45 ports, tilted to an isometric view.
 * A larger board sits in the middle with smaller satellite boards around it.
 * SVGRenderer draws LineBasicMaterial as SVG strokes, so the whole thing is
 * procedural geometry — still no assets.
 *
 * Slice 2 scope: the boards, static. The links between them and the
 * anime.js-driven packets come next.
 */

import {
	BoxGeometry,
	BufferGeometry,
	EdgesGeometry,
	Float32BufferAttribute,
	Group,
	LineBasicMaterial,
	LineSegments,
	OrthographicCamera,
	Scene,
} from "three";
import { SVGRenderer } from "three/addons/renderers/SVGRenderer.js";

export interface LoginScene {
	/** Tear down the scene: stop observing, detach the SVG, free resources. */
	dispose(): void;
}

/** Deep blue wireframe stroke, a touch brighter for the central unit. */
const SWITCH_COLOR = "#3b63e6";
const SATELLITE_COLOR = "#2f4bb0";

/** Isometric tilt applied to every board so they read as 3D line art. */
const ISO_ROT_X = -0.34;
const ISO_ROT_Y = 0.62;

/** Board dimensions in local units (wide, shallow, thin — a 1U switch). */
const BOARD_W = 6;
const BOARD_H = 1.1;
const BOARD_D = 3.2;

const CENTRAL_SCALE = 0.62;
const SATELLITE_SCALE = 0.3;

/** Satellite placements around the switch, as [x, y] world coordinates. */
const SATELLITE_POSITIONS: ReadonlyArray<readonly [number, number]> = [
	[-3.3, 2.1],
	[3.3, 2.1],
	[-3.4, -2.0],
	[3.4, -2.0],
	[0, 3.3],
	[0, -3.3],
];

/** Resources to free on teardown. */
interface Disposables {
	geometries: BufferGeometry[];
	materials: LineBasicMaterial[];
}

/** Push the four edges of an axis-aligned rectangle (on plane z) as segments. */
function pushRect(
	out: number[],
	cx: number,
	cy: number,
	w: number,
	h: number,
	z: number,
): void {
	const x0 = cx - w / 2;
	const x1 = cx + w / 2;
	const y0 = cy - h / 2;
	const y1 = cy + h / 2;
	const corners = [
		[x0, y0],
		[x1, y0],
		[x1, y1],
		[x0, y1],
	];
	for (let i = 0; i < 4; i++) {
		const a = corners[i];
		const b = corners[(i + 1) % 4];
		out.push(a[0], a[1], z, b[0], b[1], z);
	}
}

/** Push a circle outline (on plane z) approximated by `segments` edges. */
function pushCircle(
	out: number[],
	cx: number,
	cy: number,
	r: number,
	z: number,
	segments = 14,
): void {
	for (let i = 0; i < segments; i++) {
		const t0 = (i / segments) * Math.PI * 2;
		const t1 = ((i + 1) / segments) * Math.PI * 2;
		out.push(cx + Math.cos(t0) * r, cy + Math.sin(t0) * r, z);
		out.push(cx + Math.cos(t1) * r, cy + Math.sin(t1) * r, z);
	}
}

/** Edges of a box centred at (cx, cy, cz), tracked for disposal. */
function boxEdges(
	cx: number,
	cy: number,
	cz: number,
	w: number,
	h: number,
	d: number,
	material: LineBasicMaterial,
	disposables: Disposables,
): LineSegments {
	const box = new BoxGeometry(w, h, d);
	const edges = new EdgesGeometry(box);
	box.dispose();
	disposables.geometries.push(edges);
	const segs = new LineSegments(edges, material);
	segs.position.set(cx, cy, cz);
	return segs;
}

/** Build one Vega switch as a wireframe group (untransformed, at the origin). */
function buildBoard(
	material: LineBasicMaterial,
	disposables: Disposables,
): Group {
	const group = new Group();

	// Chassis.
	group.add(
		boxEdges(0, 0, 0, BOARD_W, BOARD_H, BOARD_D, material, disposables),
	);

	// Rack ears: thin plates flanking the front of the chassis.
	const earX = BOARD_W / 2 + 0.22;
	const earZ = BOARD_D / 2 - 0.4;
	group.add(
		boxEdges(-earX, 0, earZ, 0.4, BOARD_H * 1.5, 0.5, material, disposables),
	);
	group.add(
		boxEdges(earX, 0, earZ, 0.4, BOARD_H * 1.5, 0.5, material, disposables),
	);

	// Front-panel port outlines, drawn on the front face.
	const fz = BOARD_D / 2 + 0.002;
	const front: number[] = [];
	pushRect(front, -2.45, 0, 0.5, 0.55, fz); // LED block
	pushRect(front, -1.55, 0, 0.34, 0.62, fz); // SFP 1
	pushRect(front, -1.14, 0, 0.34, 0.62, fz); // SFP 2
	const cols = [-0.25, 0.3, 0.85, 1.4];
	const rows = [0.21, -0.21];
	for (const cy of rows) {
		for (const cx of cols) {
			pushRect(front, cx, cy, 0.42, 0.32, fz); // RJ45
		}
	}
	pushCircle(front, 2.35, 0, 0.17, fz); // DC jack

	const frontGeo = new BufferGeometry();
	frontGeo.setAttribute("position", new Float32BufferAttribute(front, 3));
	disposables.geometries.push(frontGeo);
	group.add(new LineSegments(frontGeo, material));

	return group;
}

/** Build the scene inside `host` and return a handle that tears it down. */
export function createLoginScene(host: HTMLElement): LoginScene {
	const scene = new Scene();

	let width = host.clientWidth || 1;
	let height = host.clientHeight || 1;

	// Orthographic so every board shows the same isometric angle.
	const viewSize = 4.4;
	const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
	camera.position.set(0, 0, 20);
	const applyCamera = (): void => {
		const aspect = width / height;
		camera.left = -viewSize * aspect;
		camera.right = viewSize * aspect;
		camera.top = viewSize;
		camera.bottom = -viewSize;
		camera.updateProjectionMatrix();
	};

	const renderer = new SVGRenderer();
	renderer.sortObjects = false;
	renderer.setSize(width, height);

	const svg = renderer.domElement;
	svg.style.position = "absolute";
	svg.style.inset = "0";
	svg.style.width = "100%";
	svg.style.height = "100%";
	host.appendChild(svg);

	const disposables: Disposables = { geometries: [], materials: [] };

	const satelliteMaterial = new LineBasicMaterial({ color: SATELLITE_COLOR });
	const switchMaterial = new LineBasicMaterial({ color: SWITCH_COLOR });
	disposables.materials.push(satelliteMaterial, switchMaterial);

	// Satellites first (behind), then the central switch on top.
	for (const [x, y] of SATELLITE_POSITIONS) {
		const board = buildBoard(satelliteMaterial, disposables);
		board.rotation.set(ISO_ROT_X, ISO_ROT_Y, 0);
		board.scale.setScalar(SATELLITE_SCALE);
		board.position.set(x, y, 0);
		scene.add(board);
	}
	const central = buildBoard(switchMaterial, disposables);
	central.rotation.set(ISO_ROT_X, ISO_ROT_Y, 0);
	central.scale.setScalar(CENTRAL_SCALE);
	scene.add(central);

	const render = (): void => {
		renderer.render(scene, camera);
		// SVGRenderer repaints an opaque backdrop on its element every render;
		// clear it afterwards so the CSS gradient/starfield placeholder shows
		// through behind the scene.
		svg.style.backgroundColor = "transparent";
	};

	const onResize = (): void => {
		width = host.clientWidth || 1;
		height = host.clientHeight || 1;
		renderer.setSize(width, height);
		applyCamera();
		render();
	};

	const resizeObserver = new ResizeObserver(onResize);
	resizeObserver.observe(host);

	applyCamera();
	render();

	return {
		dispose(): void {
			resizeObserver.disconnect();
			svg.remove();
			for (const g of disposables.geometries) g.dispose();
			for (const m of disposables.materials) m.dispose();
			scene.clear();
		},
	};
}
