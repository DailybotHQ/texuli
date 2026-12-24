<script lang="ts" module>
import type { Component } from 'svelte';
import type { HeldPicture as HeldPictureItem } from './held-pictures.ts';

/** What a waiting picture is painted from: the component it stands for, and why it waits. */
export interface HeldPaint {
  readonly component: Component<Record<string, unknown>>;
  readonly props: Readonly<Record<string, unknown>>;
  readonly held: readonly HeldPictureItem[];
}
</script>

<script lang="ts">
import { onDestroy, type Snippet } from 'svelte';
import { getPlayerLabels, getPlayerPictures } from './context.ts';

/**
 * Stands where a picture of another site would be: its text and a button that
 * names the site. The picture loads when a person presses, never before.
 */
let { heldPaint, children, ...rest }: { heldPaint: HeldPaint; children?: Snippet } = $props();

const labels = getPlayerLabels();
const pictures = getPlayerPictures();
const waiting = $derived(heldPaint.held.filter(({ address }) => !pictures?.granted(address)));
const origins = $derived([
  ...new Set(waiting.flatMap(({ origin }) => (origin === null ? [] : [origin]))),
]);
const blocked = $derived(waiting.some(({ origin }) => origin === null));
const Painted = $derived(heldPaint.component);

const owner = {};
$effect(() => {
  pictures?.show(owner, waiting);
});
onDestroy(() => pictures?.show(owner, []));

function textOf(value: unknown, depth = 0): string[] {
  if (depth > 8 || typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, entry]) =>
    key === 'alt' && typeof entry === 'string' && entry.trim() !== ''
      ? [entry.trim()]
      : textOf(entry, depth + 1)
  );
}
const text = $derived(textOf(heldPaint.props).slice(0, 5).join(', ') || labels().mediaNoAlt);
const say = (origin: string) => labels().showPicture.replaceAll('{site}', new URL(origin).host);
</script>

{#if waiting.length === 0}
  <Painted {...heldPaint.props} {...rest} {children} />
{:else}
  <div class="tx-player__held-picture" data-tx-player-held-picture>
    <p>{text}</p>
    {#if !blocked}
      {#each origins as origin (origin)}
        <button type="button" onclick={() => pictures?.grant(origin)}>{say(origin)}</button>
      {/each}
    {/if}
  </div>
{/if}
