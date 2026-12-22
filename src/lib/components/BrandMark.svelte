<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import { brand } from "#brand";
import { getTheme } from "#lib/theme.svelte.ts";
import { cn } from "#lib/utils.ts";

let { class: className }: { class?: string } = $props();

const logo = $derived(
	getTheme() === "dark" ? (brand.logoDark ?? brand.logo) : brand.logo,
);
</script>

<span class={cn("flex items-center gap-2.5 font-mono text-lg font-bold", className)}>
	<img src={logo} alt="" class="h-8 w-auto" />
	{brand.name}
</span>
