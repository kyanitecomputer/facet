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
 * Slice 1 scope: stand up the render pipeline (scene, camera, SVGRenderer,
 * resize, disposal) and draw a handful of placeholder "nodes" to prove it end
 * to end. The switch/nodes geometry (via SVGLoader) and the anime.js-driven
 * traffic land in later slices.
 */

import {
	IcosahedronGeometry,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	Scene,
} from "three";
import { SVGRenderer } from "three/addons/renderers/SVGRenderer.js";

export interface LoginScene {
	/** Tear down the scene: stop observing, detach the SVG, free GPU-less resources. */
	dispose(): void;
}

/** Placeholder node tint until the palette is wired to the theme tokens. */
const NODE_COLOR = "#8aa8ff";

/** Rough positions of the placeholder nodes, in world units. */
const NODE_POSITIONS: ReadonlyArray<readonly [number, number]> = [
	[-3, 1.4],
	[-1.4, -1.8],
	[1.6, 1.9],
	[3.1, -1.1],
	[0.2, 0.4],
];

/** Build the scene inside `host` and return a handle that tears it down. */
export function createLoginScene(host: HTMLElement): LoginScene {
	const scene = new Scene();

	let width = host.clientWidth || 1;
	let height = host.clientHeight || 1;

	const camera = new PerspectiveCamera(45, width / height, 0.1, 100);
	camera.position.set(0, 0, 9);

	const renderer = new SVGRenderer();
	renderer.setSize(width, height);

	const svg = renderer.domElement;
	svg.style.position = "absolute";
	svg.style.inset = "0";
	svg.style.width = "100%";
	svg.style.height = "100%";
	host.appendChild(svg);

	// Shared geometry/material across the placeholder nodes — one of each to
	// dispose. SVGRenderer flattens each face to a filled polygon.
	const geometry = new IcosahedronGeometry(0.35, 0);
	const material = new MeshBasicMaterial({ color: NODE_COLOR });
	for (const [x, y] of NODE_POSITIONS) {
		const node = new Mesh(geometry, material);
		node.position.set(x, y, 0);
		scene.add(node);
	}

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
			geometry.dispose();
			material.dispose();
			scene.clear();
		},
	};
}
