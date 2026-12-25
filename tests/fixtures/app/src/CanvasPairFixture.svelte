<script lang="ts">
// Two people on one shared canvas, side by side. Ada's session shows every
// picture, Lin's only what the default tier allows. They start apart:
// `join()` connects them, as after a moment without a network.
import { CanvasEditor } from '@texuli/canvas/editor';
import type { CanvasDocument } from '@texuli/canvas/model';
import { createCanvasSync } from '@texuli/canvas/sync';
import { createMemorySyncHub } from '@texuli/document/sync';
import { onMount } from 'svelte';

const canvas: CanvasDocument = {
  format: 'texuli-canvas',
  formatVersion: 1,
  shapes: [{ id: 'start', type: 'rect', x: 16, y: 16, width: 96, height: 56, text: 'Start' }],
  connectors: [],
};
const hub = createMemorySyncHub();
const people = [
  { name: 'Ada', sync: createCanvasSync({ replica: 'ada', canvas, trust: 'developer' }) },
  { name: 'Lin', sync: createCanvasSync({ replica: 'lin', canvas }) },
];

onMount(() => {
  (window as unknown as { txPair: object }).txPair = {
    join: () => {
      for (const [color, { name, sync }] of people.entries())
        sync.connect(hub.adapter(), { name, color });
    },
    shapes: (index: number) => JSON.parse(JSON.stringify(people[index]?.sync.canvas.shapes)),
    addPicture: () =>
      people[0]?.sync.apply([
        {
          op: 'add',
          parent: null,
          shape: {
            id: 'mill',
            type: 'image',
            x: 16,
            y: 96,
            width: 64,
            height: 64,
            ref: 'http://example.com/mill.png',
            alt: 'A mill',
          },
        },
      ]).ok,
  };
  const status = document.getElementById('canvas-status');
  if (status) status.textContent = 'Ready';
});
</script>

<div class="pair">
  {#each people as { name, sync } (name)}
    <section aria-label={name}><CanvasEditor {sync} /></section>
  {/each}
</div>

<style>
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  section { min-inline-size: 0; min-block-size: 32rem; }
</style>
