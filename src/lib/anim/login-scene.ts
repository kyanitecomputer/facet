/**
 * login-scene — the optional animated backdrop for the login art panel.
 *
 * Rendered with three.js's SVGRenderer rather than WebGL: the output is plain
 * vector DOM, needs no large mesh/texture assets, degrades where WebGL is
 * blocked, and lets Vite tree-shake the WebGL renderer out of this lazily
 * imported chunk. The trade-off is no shader effects (bloom, etc.), so any
 * glow is faked with fills later.
 *
 * This module is only ever reached through a dynamic import behind the
 * `shouldAnimateArt` gate, so `three` never enters the main login bundle.
 *
 * Slice 2 scope: the geometry is now the real thing — a central switch and a
 * ring of satellite nodes, authored as tiny inline SVGs and turned into flat
 * shapes with SVGLoader (no mesh/texture assets). Still a static render; the
 * links and the anime.js-driven traffic land next.
 */

import {
	Box3,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	Scene,
	ShapeGeometry,
	Vector3,
} from "three";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { SVGRenderer } from "three/addons/renderers/SVGRenderer.js";

export interface LoginScene {
	/** Tear down the scene: stop observing, detach the SVG, free resources. */
	dispose(): void;
}

/**
 * A network switch: a chassis with a row of ports and two status LEDs. Colours
 * are baked into the fills (SVGLoader reads them); the blue family matches the
 * placeholder's neon-on-indigo look. Wiring these to the theme tokens is a
 * later polish step.
 */
const SWITCH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 56">
	<rect x="2" y="10" width="156" height="36" rx="6" fill="#33427a"/>
	<rect x="16" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="33" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="50" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="67" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="84" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="101" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="118" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<rect x="135" y="30" width="11" height="11" rx="2" fill="#8aa8ff"/>
	<circle cx="20" cy="19" r="3" fill="#9db4ff"/>
	<circle cx="33" cy="19" r="3" fill="#9db4ff"/>
</svg>`;

/** A satellite device: a rounded body with a bright core. */
const NODE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44">
	<rect x="6" y="6" width="32" height="32" rx="7" fill="#3c4f8f"/>
	<circle cx="22" cy="22" r="7" fill="#9db4ff"/>
</svg>`;

/** Node placements around the switch, as [x, y] world coordinates. */
const NODE_POSITIONS: ReadonlyArray<readonly [number, number]> = [
	[-3.0, 2.0],
	[3.0, 2.0],
	[-3.2, -2.0],
	[3.2, -2.0],
	[0, 3.2],
	[0, -3.2],
];

const SWITCH_WORLD_WIDTH = 4.6;
const NODE_WORLD_WIDTH = 0.95;

/** Resources to free on teardown. */
interface Disposables {
	geometries: ShapeGeometry[];
	materials: MeshBasicMaterial[];
}

/**
 * Parse an inline SVG into a flat, origin-centred group of filled shapes,
 * scaled so its width is `worldWidth`. SVG is y-down, so the shapes are
 * flipped to sit upright in three's y-up space.
 */
function buildArt(
	svg: string,
	worldWidth: number,
	disposables: Disposables,
): Group {
	const inner = new Group();
	const { paths } = new SVGLoader().parse(svg);
	for (const path of paths) {
		const material = new MeshBasicMaterial({
			color: path.color,
			side: DoubleSide,
		});
		disposables.materials.push(material);
		for (const shape of SVGLoader.createShapes(path)) {
			const geometry = new ShapeGeometry(shape);
			disposables.geometries.push(geometry);
			inner.add(new Mesh(geometry, material));
		}
	}
	inner.scale.y = -1;

	// Centre the shapes on the origin, then scale the wrapper to world size.
	const box = new Box3().setFromObject(inner);
	const size = box.getSize(new Vector3());
	const center = box.getCenter(new Vector3());
	inner.position.x -= center.x;
	inner.position.y -= center.y;

	const outer = new Group();
	outer.add(inner);
	outer.scale.setScalar(worldWidth / (size.x || 1));
	return outer;
}

/** Build the scene inside `host` and return a handle that tears it down. */
export function createLoginScene(host: HTMLElement): LoginScene {
	const scene = new Scene();

	let width = host.clientWidth || 1;
	let height = host.clientHeight || 1;

	const camera = new PerspectiveCamera(45, width / height, 0.1, 100);
	camera.position.set(0, 0, 10);

	const renderer = new SVGRenderer();
	// Keep document/add order for coplanar shapes so ports paint over the
	// chassis rather than being z-sorted arbitrarily.
	renderer.sortObjects = false;
	renderer.setSize(width, height);

	const svg = renderer.domElement;
	svg.style.position = "absolute";
	svg.style.inset = "0";
	svg.style.width = "100%";
	svg.style.height = "100%";
	host.appendChild(svg);

	const disposables: Disposables = { geometries: [], materials: [] };

	// Nodes first (behind), then the switch on top where they overlap.
	for (const [x, y] of NODE_POSITIONS) {
		const node = buildArt(NODE_SVG, NODE_WORLD_WIDTH, disposables);
		node.position.set(x, y, 0);
		scene.add(node);
	}
	const switchUnit = buildArt(SWITCH_SVG, SWITCH_WORLD_WIDTH, disposables);
	scene.add(switchUnit);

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
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		render();
	};

	const resizeObserver = new ResizeObserver(onResize);
	resizeObserver.observe(host);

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
