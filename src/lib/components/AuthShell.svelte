<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import type { Snippet } from "svelte";
import { brand } from "#brand";
import BrandMark from "#lib/components/BrandMark.svelte";
import LanguageSwitcher from "#lib/components/LanguageSwitcher.svelte";
import LoginArt from "#lib/components/LoginArt.svelte";
import ThemeToggle from "#lib/components/ThemeToggle.svelte";

interface Props {
	/** Title of the browser tab. */
	title: string;
	headline: string;
	intro: string;
	children: Snippet;
}

let { title, headline, intro, children }: Props = $props();
</script>

<!-- What there is before the app: signing in, and changing the password first. -->
<svelte:head>
	<title>{brand.name} · {title}</title>
</svelte:head>

<div class="grid min-h-screen grid-cols-1 lg:grid-cols-[minmax(0,32rem)_1fr]">
	<!-- Left: the form. -->
	<div class="relative flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
		<div class="absolute right-4 top-4 flex items-center gap-1">
			<LanguageSwitcher />
			<ThemeToggle />
		</div>

		<div class="mx-auto w-full max-w-sm">
			<BrandMark class="mb-8" />

			<h1 class="border-b-2 border-foreground pb-2 text-xl font-bold">{headline}</h1>
			<p class="mt-2.5 text-sm text-foreground-muted">{intro}</p>

			{@render children()}
		</div>
	</div>

	<!-- Right: decorative board. -->
	<LoginArt class="hidden lg:block" />
</div>
