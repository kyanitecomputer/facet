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
 * The subject is a single Milk-V Vega switch, drawn as a thin 3D wireframe
 * (glowing deep-blue line art) tilted to an isometric view with its front
 * panel — an LED block, two SFP cages, a two-by-four RJ45 grid, the DC jack,
 * and flat rack ears — facing the viewer. SVGRenderer draws LineBasicMaterial
 * as SVG strokes, so the whole thing is procedural geometry with no assets.
 *
 * Slice scope: the board, static and correctly oriented. Cables plugged into
 * the ports and the anime.js-driven packets come next.
 */

import { animate } from "animejs";
// Registers anime.js's official three.js target adapter so animate() can drive
// Object3D position (x/y/z) and material opacity directly.
import "animejs/adapters/three";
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

/** Deep blue wireframe stroke. */
const SWITCH_COLOR = "#3b63e6";
/** Cable stroke (a touch lighter than the chassis) and the moving packet. */
const CABLE_COLOR = "#5478ee";
const PACKET_COLOR = "#d6e4ff";

/** Isometric tilt: front panel toward the viewer, a little of the top showing. */
const ISO_ROT_X = 0.3;
const ISO_ROT_Y = -0.5;

/** Board dimensions in local units (wide, shallow, thin — a 1U switch). */
const BOARD_W = 6;
const BOARD_H = 1.15;
const BOARD_D = 3.0;

const CENTRAL_SCALE = 0.82;

/** RJ45 grid layout on the front face, reused by the board and the cables. */
const RJ45_COLS = [-0.2, 0.35, 0.9, 1.45];
const RJ45_ROWS = [0.23, -0.23];

/** Ports the cables plug into: the whole bottom row plus the top outer pair. */
const CABLE_PORTS: ReadonlyArray<readonly [number, number]> = [
	[RJ45_COLS[0], RJ45_ROWS[1]],
	[RJ45_COLS[1], RJ45_ROWS[1]],
	[RJ45_COLS[2], RJ45_ROWS[1]],
	[RJ45_COLS[3], RJ45_ROWS[1]],
	[RJ45_COLS[0], RJ45_ROWS[0]],
	[RJ45_COLS[3], RJ45_ROWS[0]],
];

/** Points sampled along each cable, and opacity bands used to fade them out. */
const CABLE_SAMPLES = 14;
const FADE_BANDS = 6;
const CABLE_NEAR_OPACITY = 0.5;
const CABLE_FAR_OPACITY = 0.04;

/** Resources to free on teardown. */
interface Disposables {
	geometries: BufferGeometry[];
	materials: LineBasicMaterial[];
}

type Point = { x: number; y: number; z: number };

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

/** Build one Vega switch as a wireframe group (untransformed, at the origin). */
function buildBoard(
	material: LineBasicMaterial,
	disposables: Disposables,
): Group {
	const group = new Group();

	// Chassis box.
	const box = new BoxGeometry(BOARD_W, BOARD_H, BOARD_D);
	const chassis = new EdgesGeometry(box);
	box.dispose();
	disposables.geometries.push(chassis);
	group.add(new LineSegments(chassis, material));

	// Everything else is drawn flat on the front face.
	const fz = BOARD_D / 2 + 0.002;
	const front: number[] = [];

	// Rack ears: flat plates flanking the chassis, taller than it, with slots.
	const earW = 0.55;
	const earH = BOARD_H * 1.7;
	for (const sign of [-1, 1]) {
		const ex = sign * (BOARD_W / 2 + earW / 2 + 0.04);
		pushRect(front, ex, 0, earW, earH, fz);
		for (const sy of [0.34, 0, -0.34]) {
			pushRect(front, ex, sy * earH, earW * 0.5, 0.1, fz);
		}
	}

	// LED status block.
	pushRect(front, -2.3, 0, 0.5, 0.6, fz);

	// Two SFP cages.
	pushRect(front, -1.5, 0, 0.34, 0.66, fz);
	pushRect(front, -1.08, 0, 0.34, 0.66, fz);

	// Two-by-four RJ45 grid.
	for (const cy of RJ45_ROWS) {
		for (const cx of RJ45_COLS) {
			pushRect(front, cx, cy, 0.44, 0.34, fz);
		}
	}

	// DC power jack.
	pushCircle(front, 2.3, 0, 0.18, fz);

	const frontGeo = new BufferGeometry();
	frontGeo.setAttribute("position", new Float32BufferAttribute(front, 3));
	disposables.geometries.push(frontGeo);
	group.add(new LineSegments(frontGeo, material));

	return group;
}

/** Sample a quadratic Bézier from p0 to p2 (control p1) into `count` points. */
function quadPoints(p0: Point, p1: Point, p2: Point, count: number): Point[] {
	const points: Point[] = [];
	for (let i = 0; i < count; i++) {
		const t = i / (count - 1);
		const u = 1 - t;
		points.push({
			x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
			y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
			z: u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z,
		});
	}
	return points;
}

/**
 * Route a cable out of each port: straight off the front face, then curving
 * outward (ports fan apart) and drifting down toward the viewer.
 */
function routeCables(): Point[][] {
	const z0 = BOARD_D / 2;
	return CABLE_PORTS.map(([px, py]) => {
		const p0 = { x: px, y: py, z: z0 };
		const p1 = { x: px * 1.3, y: py * 1.2, z: z0 + 1.3 };
		const p2 = { x: px * 2.6, y: py * 1.7 - 1.0, z: z0 + 2.9 };
		return quadPoints(p0, p1, p2, CABLE_SAMPLES);
	});
}

/**
 * Add the cables to `group` as fade bands: each cable's segments go into one of
 * a fixed number of LineSegments whose opacity steps down from the port to the
 * far end, so the cables dissolve into the background. Returns the sampled
 * cable points for the packets to follow.
 */
function buildCables(
	group: Group,
	cables: Point[][],
	disposables: Disposables,
): void {
	const bands: number[][] = Array.from({ length: FADE_BANDS }, () => []);
	for (const points of cables) {
		const segments = points.length - 1;
		for (let i = 0; i < segments; i++) {
			const band = Math.min(
				FADE_BANDS - 1,
				Math.floor((i / segments) * FADE_BANDS),
			);
			const a = points[i];
			const b = points[i + 1];
			bands[band].push(a.x, a.y, a.z, b.x, b.y, b.z);
		}
	}
	for (let band = 0; band < FADE_BANDS; band++) {
		if (bands[band].length === 0) continue;
		const geometry = new BufferGeometry();
		geometry.setAttribute(
			"position",
			new Float32BufferAttribute(bands[band], 3),
		);
		disposables.geometries.push(geometry);
		const t = band / (FADE_BANDS - 1);
		const material = new LineBasicMaterial({
			color: CABLE_COLOR,
			opacity:
				CABLE_NEAR_OPACITY + (CABLE_FAR_OPACITY - CABLE_NEAR_OPACITY) * t,
		});
		disposables.materials.push(material);
		group.add(new LineSegments(geometry, material));
	}
}

/** Build the scene inside `host` and return a handle that tears it down. */
export function createLoginScene(host: HTMLElement): LoginScene {
	const scene = new Scene();

	let width = host.clientWidth || 1;
	let height = host.clientHeight || 1;

	// Orthographic so the board keeps a clean isometric angle.
	const viewSize = 3.6;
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

	const material = new LineBasicMaterial({ color: SWITCH_COLOR });
	disposables.materials.push(material);

	const board = buildBoard(material, disposables);
	board.rotation.set(ISO_ROT_X, ISO_ROT_Y, 0);
	board.scale.setScalar(CENTRAL_SCALE);
	scene.add(board);

	// Cables (faded) plugged into the ports, and the sampled paths for packets.
	const cables = routeCables();
	buildCables(board, cables, disposables);

	const render = (): void => {
		renderer.render(scene, camera);
		// SVGRenderer repaints an opaque backdrop on its element every render;
		// clear it afterwards so the CSS gradient/starfield placeholder shows
		// through behind the scene.
		svg.style.backgroundColor = "transparent";
	};

	// A small bright square that rides each cable as a "packet". The anime.js
	// three adapter drives position (x/y/z) and material opacity directly, so a
	// pulse leaves the port and fades out as it travels down the cable.
	const packetGeo = new BufferGeometry();
	const packetVerts: number[] = [];
	pushRect(packetVerts, 0, 0, 0.14, 0.14, 0);
	packetGeo.setAttribute(
		"position",
		new Float32BufferAttribute(packetVerts, 3),
	);
	disposables.geometries.push(packetGeo);

	const animations = cables.map((points, i) => {
		const packetMaterial = new LineBasicMaterial({
			color: PACKET_COLOR,
			linewidth: 2.5,
		});
		disposables.materials.push(packetMaterial);
		const packet = new LineSegments(packetGeo, packetMaterial);
		packet.position.set(points[0].x, points[0].y, points[0].z);
		board.add(packet);
		return animate(packet, {
			x: points.slice(1).map((p) => p.x),
			y: points.slice(1).map((p) => p.y),
			z: points.slice(1).map((p) => p.z),
			opacity: [1, 1, 0],
			duration: 2400 + i * 140,
			delay: i * 260,
			ease: "linear",
			loop: true,
		});
	});

	// One driver ticks the render once per frame, after the packets update.
	const driver = animate(
		{ v: 0 },
		{ v: 1, duration: 1000, ease: "linear", loop: true, onUpdate: render },
	);
	animations.push(driver);

	const onVisibility = (): void => {
		for (const a of animations) {
			if (document.hidden) a.pause();
			else a.resume();
		}
	};
	document.addEventListener("visibilitychange", onVisibility);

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
			document.removeEventListener("visibilitychange", onVisibility);
			for (const a of animations) a.cancel();
			resizeObserver.disconnect();
			svg.remove();
			for (const g of disposables.geometries) g.dispose();
			for (const m of disposables.materials) m.dispose();
			scene.clear();
		},
	};
}
