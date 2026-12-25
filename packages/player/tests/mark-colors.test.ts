import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_LOADERS } from '../src/loaders.ts';
import Player from '../src/Player.svelte';

/**
 * The colors a document gives to the marks of a chart: whatever is written
 * there, only a color reaches the page. Every chart the player can paint takes
 * part, with a color on every item of its data.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const REFUSED = [
  'url(https://mark.example/a.png)',
  'u\\72l(https://mark.example/a.png)',
  'image-set("https://mark.example/a.png" 1x)',
  'var(--none, url(https://mark.example/a.png))',
  'red;background-image:url(https://mark.example/a.png)',
  'red;position:fixed;inset:0',
];
const text = { title: 'Sales', description: 'Sales by day.' };
const series = ['a', 'b'].map((id) => ({
  id,
  label: `Series ${id}`,
  points: [1, 2, 3].map((x) => ({ x, y: 10 + x })),
}));
const cartesian = { ...text, series };
const points = [1, 2, 3].map((x) => ({ id: `p${x}`, label: `P${x}`, x, y: 10 + x, r: 2 }));
const list = [
  { id: 'a', label: 'North', value: 3 },
  { id: 'b', label: 'South', value: 5 },
];
const root = { id: 'root', label: 'All', children: list };
const links = [{ source: 'a', target: 'b', value: 2 }];
const single = { label: 'Sales', value: 4, max: 9 };

/** Every chart the player loads, with marks to draw. */
const CHARTS: Record<string, Record<string, unknown>> = {
  'charts-area': cartesian,
  'charts-bar': cartesian,
  'charts-cartesian': { ...cartesian, kind: 'line' },
  'charts-combo': cartesian,
  'charts-line': cartesian,
  'charts-stacked-bar': cartesian,
  'charts-bullet': { ...single, target: 5, ranges: [3, 6, 9] },
  'charts-gauge': single,
  'charts-progress-ring': single,
  'charts-sparkline': { label: 'Sales', values: [1, 2, 3] },
  'charts-canvas-renderer': { kind: 'bar', series, width: 200, height: 100 },
  'charts-funnel': { ...text, steps: list },
  'charts-network': { ...text, nodes: list, links },
  'charts-sankey': { ...text, nodes: list, links },
  'charts-geo-map': { ...text, data: { oceania: 4 } },
  'charts-geo-point-map': {
    ...text,
    points: [{ id: 'p', label: 'Store', region: 'oceania', value: 4 }],
  },
  'charts-bubble': { ...text, points },
  'charts-scatter': { ...text, points },
  'charts-heatmap': { ...text, cells: [{ id: 'c', x: 'Mon', y: 'North', value: 4 }] },
  'charts-donut': { ...text, labels: {}, data: list },
  'charts-pie': { ...text, labels: {}, data: list },
  'charts-sunburst': { ...text, labels: {}, root },
  'charts-treemap': { ...text, labels: {}, root },
};

/**
 * The charts whose documents give a color to a mark; the others paint the theme's only.
 * `annotations` are not here: a played document of this version cannot carry them.
 */
const COLORED = /^charts-(area|bar|cartesian|combo|line|stacked-bar|bubble|scatter)$/;

/** Every item of a list that is an object gets the color, and so does a tree. */
function paint(value: unknown, color: string, item = false): unknown {
  if (Array.isArray(value)) return value.map((entry) => paint(entry, color, true));
  if (value === null || typeof value !== 'object') return value;
  const inner = Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, paint(entry, color, key === 'root')])
  );
  return item ? { ...inner, color } : inner;
}

async function play(id: string, props: Record<string, unknown>) {
  const { container } = render(Player, {
    blueprint: {
      format: 'texuli-blueprint',
      version: 1,
      id: 'mark-colors',
      catalog: '0'.repeat(64),
      status: 'draft',
      createdAt: '2026-10-27T09:00:00Z',
      updatedAt: '2026-10-27T09:00:00Z',
      generator: { kind: 'tool', name: 'parity' },
      tree: { id: 'layout-page', props: { title: 'Charts' }, children: [{ id, props }] },
    } as never,
    label: 'Charts',
    // Some charts take no color: their documents are refused, and preview paints those too.
    invalidPolicy: 'preview',
  });
  await vi.waitFor(
    () => {
      expect(
        container.querySelector('[data-tx-component="charts"], figure, svg, canvas')
      ).not.toBeNull();
      expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    },
    { timeout: 15_000 }
  );
  if (/^charts-(area|bar|cartesian|combo|line|stacked-bar)$/.test(id)) {
    const plot = await vi.waitFor(
      () => {
        const found = container.querySelector('[role="application"]');
        expect(found).not.toBeNull();
        return found as Element;
      },
      { timeout: 15_000 }
    );
    await fireEvent.focus(plot);
    await fireEvent.keyDown(plot, { key: 'ArrowRight' });
    await vi.waitFor(() =>
      expect(container.querySelector('.tx-chart-tooltip__swatch')).not.toBeNull()
    );
  }
  return container;
}

describe('the colors of a played chart', () => {
  it('covers every chart the player loads', () => {
    expect(Object.keys(CHARTS).sort()).toEqual(
      Object.keys(PLAYER_LOADERS)
        .filter((id) => id.startsWith('charts-'))
        .sort()
    );
  });

  for (const [id, props] of Object.entries(CHARTS))
    it(id, { timeout: 60_000 }, async () => {
      // An honest color shows that the marks are painted when the page is read.
      const honest = await play(id, paint(props, 'rgb(1 2 3)') as Record<string, unknown>);
      if (COLORED.test(id)) {
        expect(honest.innerHTML).toContain('="rgb(1 2 3)"');
        const swatch = honest.querySelector('.tx-chart-tooltip__swatch');
        if (!/bubble|scatter/.test(id)) expect(swatch?.getAttribute('style')).toContain('rgb(');
      }
      cleanup();
      for (const color of REFUSED) {
        const container = await play(id, paint(props, color) as Record<string, unknown>);
        const markup = container.innerHTML.replaceAll(/url\((?:"|&quot;)?#[^)]*\)/gu, '');
        expect(markup).not.toMatch(/url\(|image-set\(|\\7|mark\.example|position:\s*fixed/iu);
        cleanup();
      }
    });
});
