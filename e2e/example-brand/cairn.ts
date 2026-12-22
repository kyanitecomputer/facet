// SPDX-License-Identifier: Apache-2.0 OR MIT
// Copyright (c) The Kyanite Authors

import "./accent.css";
import type { Brand } from "#lib/brand/brand.ts";
import loginImage from "./login.svg";
import logo from "./logo.svg";
import logoDark from "./logo-dark.svg";

export const brand: Brand = {
	vendor: "Example",
	name: "Outpost",
	logo,
	logoDark,
	favicon: logo,
	loginImage,
};
