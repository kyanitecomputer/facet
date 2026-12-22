<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- Copyright (c) The Kyanite Authors -->
<script lang="ts">
import type { Snippet } from "svelte";

let { children }: { children: Snippet } = $props();
</script>

<!-- Wide tables scroll in place instead of widening the page. -->
<div class="overflow-x-auto">
	<table class="ledger">{@render children()}</table>
</div>
