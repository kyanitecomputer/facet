<script lang="ts">
interface Props {
	title: string;
	subtitle?: string;
}

let { title, subtitle }: Props = $props();
</script>

<header
	class="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b-2 border-foreground pb-2"
>
	<h1 class="text-xl font-bold">{title}</h1>
	{#if subtitle}
		<p class="text-sm text-foreground-subtle">{subtitle}</p>
	{/if}
</header>
