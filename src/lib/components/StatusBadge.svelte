<script lang="ts">
import { Badge } from "#lib/components/ui/index.ts";
import type { ConnectionStatus } from "#lib/nats.svelte.ts";
import { getStatus } from "#lib/nats.svelte.ts";
import { m } from "#lib/paraglide/messages.js";

const status = $derived(getStatus());

const labels = $derived<Record<ConnectionStatus, string>>({
	connected: m.status_connected(),
	connecting: m.status_connecting(),
	disconnected: m.status_disconnected(),
	error: m.status_error(),
});

const dots: Record<ConnectionStatus, string> = {
	connected: "bg-ok",
	connecting: "bg-warn motion-safe:animate-pulse",
	disconnected: "bg-foreground-muted",
	error: "bg-error",
};
</script>

<!-- Ink on paper: only the dot is coloured, the words carry the state. -->
<Badge variant="outline" class="min-h-7">
	<span class="size-2 rounded-full {dots[status]}" aria-hidden="true"></span>
	<span>
		<span class="sr-only sm:not-sr-only">{m.connection_label()}:</span>
		{labels[status]}
	</span>
</Badge>
