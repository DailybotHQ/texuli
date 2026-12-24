import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
import type { Component } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeMarkColor } from '../src/colors/safe.ts';
import * as interaction from '../src/interaction/index.ts';

// Every chart is painted once for each color.
vi.setConfig({ testTimeout: 60_000 });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/* The colors of marks may come from a document: only colors reach the output. */

const REFUSED = [
  'url(https://mark.example/a.png)',
  'URL("https://mark.example/a.png")',
  ' uRl( https://mark.example/a.png ) red',
  'u\\72l(https://mark.example/a.png)',
  '\\75 rl(https://mark.example/a.png)',
  'u/**/rl(https://mark.example/a.png)',
  'url/**/(https://mark.example/a.png)',
  'src("https://mark.example/a.png")',
  'image("https://mark.example/a.png")',
  'image-set("https://mark.example/a.png" 1x)',
  '-webkit-image-set(url(https://mark.example/a.png) 1x)',
  'cross-fade(url(https://mark.example/a.png), red)',
  'var(--none, url(https://mark.example/a.png))',
  'var(--none, var(--other, u\\72l(https://mark.example/a.png)))',
  'color-mix(in srgb, url(https://mark.example/a.png), red)',
  'red; background: url(https://mark.example/a.png)',
  'red;background-image:url(https://mark.example/a.png)',
  'red;position:fixed;inset:0',
  'red;position:fixed;inset:0;z-index:99',
  'red !important',
  'red } * { background: url(https://mark.example/a.png)',
  // Only a plain name of the page is a local gradient.
  'url(#a) url(https://mark.example/a.png)',
  'url(https://mark.example/a.svg#a)',
  'url(//mark.example/a.svg#a)',
  "url('#a')",
  'url(#a/../b)',
];
const COLORS = [
  '#0a7',
  'url(#sales-gradient)',
  '#00aa77cc',
  'rgb(0 170 119)',
  'rgba(0, 170, 119, 0.5)',
  'hsl(160deg 100% 33% / 50%)',
  'hwb(160 0% 33%)',
  'oklch(0.6 0.1 200)',
  'oklab(60% 0.1 -0.05)',
  'lab(50% 40 59)',
  'color(display-p3 1 0.5 0)',
  'color-mix(in oklab, var(--tx-primary, #1e3a5f) 38%, transparent)',
  'light-dark(#fff, rgb(from red r g b / calc(1 / 2)))',
  'rebeccapurple',
  'Red',
  'transparent',
  'currentColor',
  'CanvasText',
  'var(--tx-chart-2)',
  'var(--tx-chart-2, var(--tx-primary, hsl(20 50% 50%)))',
];

/** The markup without the references of a chart to its own clip paths. */
const output = (root: Element) => root.outerHTML.replaceAll(/url\((?:"|&quot;)?#[^)]*\)/gu, '');

const expectColorsOnly = (root: Element) => {
  expect(output(root)).not.toMatch(/url|image|src\(|cross-fade|\\7/iu);
  expect(output(root)).not.toMatch(/position:\s*fixed|inset:\s*0|z-index:\s*99|important/iu);
  expect(output(root)).not.toContain('mark.example');
};

/** Every item of a list, and every node of a tree, gets the color. */
function paint(value: unknown, color: string, item = false): unknown {
  if (Array.isArray(value)) return value.map((entry) => paint(entry, color, true));
  if (value === null || typeof value !== 'object') return value;
  const inner = Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, paint(entry, color, key === 'root')])
  );
  return item ? { ...inner, color } : inner;
}

const text = { title: 'Sales', description: 'Sales by day.', labels: {} };
const series = ['a', 'b'].map((id) => ({
  id,
  label: `Series ${id}`,
  points: [1, 2, 3].map((x) => ({ x, y: 10 + x })),
}));
const annotations = [
  { id: 'l', type: 'line', axis: 'y', value: 12, label: 'Goal' },
  { id: 'b', type: 'band', axis: 'y', start: 10, end: 11, label: 'Range' },
  { id: 'p', type: 'point', x: 2, y: 12, label: 'Launch' },
];
const cartesian = { ...text, series, annotations };
const points = [1, 2, 3].map((x) => ({ id: `p${x}`, label: `P${x}`, x, y: 10 + x, r: 2 }));
const list = [
  { id: 'a', label: 'North', value: 3 },
  { id: 'b', label: 'South', value: 5 },
];
const root = { id: 'root', label: 'All', children: list };
const groups = [{ id: 'a', label: 'North', values: [1, 2, 3, 5, 8] }];
const links = [{ source: 'a', target: 'b', value: 2 }];
const single = { label: 'Sales', value: 4, max: 9 };

/** Every chart the package exports; the test below fails when one is missing. */
const CHARTS: Record<string, Record<string, unknown>> = {
  AreaChart: cartesian,
  BarChart: cartesian,
  CartesianChart: { ...cartesian, kind: 'line' },
  ComboChart: cartesian,
  LineChart: cartesian,
  StackedBarChart: cartesian,
  BubbleChart: { ...text, points, annotations },
  ScatterChart: { ...text, points, annotations },
  HeatmapChart: { ...text, cells: [{ id: 'c', x: 'Mon', y: 'North', value: 4 }] },
  RampLegend: { label: 'Volume', min: 0, max: 9 },
  CalendarHeatmap: {
    ...text,
    start: '2026-01-01',
    end: '2026-01-20',
    values: { '2026-01-05': 4 },
  },
  BulletChart: { ...single, target: 5, ranges: [3, 6, 9] },
  Gauge: single,
  ProgressRing: single,
  Sparkline: { label: 'Sales', values: [1, 2, 3] },
  SparklineLite: { label: 'Sales', values: [1, 2, 3] },
  FunnelChart: { ...text, steps: list },
  NetworkGraph: { ...text, nodes: list, links },
  SankeyChart: { ...text, nodes: list, links },
  GeoMap: { ...text, data: { oceania: 4 } },
  GeoPointMap: { ...text, points: [{ id: 'p', label: 'Store', region: 'oceania', value: 4 }] },
  HistogramChart: { ...text, values: [1, 2, 3, 5, 8] },
  PackChart: { ...text, root },
  DonutChart: { ...text, data: list },
  PieChart: { ...text, data: list },
  SunburstChart: { ...text, root },
  TreemapChart: { ...text, root },
  BoxPlotChart: { ...text, groups },
  ViolinChart: { ...text, groups },
  EcdfChart: { ...text, series: groups },
};

// @ts-expect-error `glob` is Vite's; this package does not take its types.
const families: Record<string, Record<string, unknown>> = import.meta.glob('../src/*/index.ts', {
  eager: true,
});
const exported = Object.fromEntries(
  Object.entries(families)
    .filter(([path]) => !/\/(interaction|annotations|axis|canvas)\//.test(path))
    .flatMap(([path, family]) =>
      Object.entries(family).map(([name, value]) => [
        path.includes('/sparkline-lite/') && name === 'Sparkline' ? 'SparklineLite' : name,
        value,
      ])
    )
    // Components start with a capital; `MatrixFrame` is the empty frame of the matrix charts.
    .filter(
      ([name, value]) =>
        /^[A-Z][a-z]/.test(name as string) &&
        !/Error$|^MatrixFrame$/.test(name as string) &&
        typeof value === 'function'
    )
) as Record<string, Component>;

describe('the guard', () => {
  it.each(REFUSED)('refuses %s', (value) => expect(safeMarkColor(value)).toBeUndefined());
  it.each(COLORS)('keeps %s as it is written', (value) => expect(safeMarkColor(value)).toBe(value));
  it('refuses what is not text, and takes no time for a long one', () => {
    for (const value of [undefined, null, 4, {}, ['red'], 'a'.repeat(257), 'a'.repeat(1_000_000)])
      expect(safeMarkColor(value)).toBeUndefined();
  });
});

describe('mark colors are colors', () => {
  it('knows every chart of the package', () => {
    expect(Object.keys(exported).sort()).toEqual(Object.keys(CHARTS).sort());
  });

  for (const [name, props] of Object.entries(CHARTS))
    it(name, () => {
      for (const color of REFUSED) {
        const { container } = render(
          exported[name] as Component,
          {
            props: paint(props, color),
          } as never
        );
        expect(container.querySelector('svg, figure')).not.toBeNull();
        expectColorsOnly(container);
        cleanup();
      }
    });

  for (const name of ['LineChart', 'AreaChart', 'BarChart', 'StackedBarChart', 'ComboChart'])
    it(`${name}: legend, annotations, hover point and tooltip swatch`, async () => {
      for (const color of REFUSED) {
        const { container } = render(
          exported[name] as Component,
          {
            props: { ...(paint(cartesian, color) as object), interactive: true },
          } as never
        );
        const plot = await waitFor(() => {
          const found = container.querySelector('[role="application"]');
          expect(found).not.toBeNull();
          return found as Element;
        });
        expect(container.querySelectorAll('[data-annotation]')).toHaveLength(3);
        await fireEvent.focus(plot);
        await fireEvent.keyDown(plot, { key: 'ArrowRight' });
        const swatch = await waitFor(() => {
          expect(container.querySelector('[data-chart-hover-point]')).not.toBeNull();
          const found = container.querySelector('.tx-chart-tooltip__swatch');
          expect(found).not.toBeNull();
          return found as Element;
        });
        expect(swatch.getAttribute('style')).toMatch(/^background-color: var\(--[^;]*\);?$/u);
        expectColorsOnly(container);
        cleanup();
      }
    });

  it('the series colors of scatter and bubble charts', () => {
    for (const name of ['ScatterChart', 'BubbleChart'])
      for (const color of REFUSED) {
        const { container } = render(
          exported[name] as Component,
          {
            props: {
              ...text,
              points: points.map((point) => ({ ...point, seriesId: 's' })),
              series: [{ id: 's', label: 'Store', color }],
            },
          } as never
        );
        expect(container.querySelector('circle')?.getAttribute('fill')).toContain('--tx-chart-1');
        expectColorsOnly(container);
        cleanup();
      }
  });

  it('a legend and a tooltip layer of their own', () => {
    const point = { x: 1, y: 1, xValue: 1, yValue: 1 };
    const plot = { x: 0, y: 0, width: 9, height: 9 };
    for (const color of REFUSED) {
      const legend = render(interaction.Legend, { items: [{ id: 'a', label: 'A', color }] });
      expectColorsOnly(legend.container);
      const layer = render(interaction.TooltipCrosshairLayer, {
        props: {
          point,
          plot,
          width: 9,
          height: 9,
          color,
          xLabel: '1',
          tooltip: true,
          rows: [{ id: 'a', label: 'A', value: '1', color, current: true }],
        },
      } as never);
      expect(layer.container.querySelector('[data-chart-hover-point]')).not.toBeNull();
      expectColorsOnly(layer.container);
      cleanup();
    }
  });

  it('the canvas drawing', async () => {
    for (const color of [...REFUSED, 'rgb(1 2 3)']) {
      const styles: unknown[] = [];
      const context = new Proxy({} as Record<string, unknown>, {
        get: () => vi.fn(),
        set: (_, key, value) => {
          if (key === 'fillStyle' || key === 'strokeStyle') styles.push(value);
          return true;
        },
      });
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        context as unknown as CanvasRenderingContext2D
      );
      render(
        exported.BarChart as Component,
        {
          props: { ...(paint({ ...text, series }, color) as object), renderer: 'canvas' },
        } as never
      );
      await waitFor(() => expect(styles.length).toBeGreaterThan(0));
      if (color === 'rgb(1 2 3)') expect(new Set(styles)).toEqual(new Set([color]));
      else expect(styles.join(' ')).not.toMatch(/url|image|src\(|\\7|mark\.example/iu);
      cleanup();
      vi.restoreAllMocks();
    }
  });

  it('every kind of color reaches marks, points, annotations and the legend as written', async () => {
    for (const color of COLORS) {
      const bars = render(
        exported.BarChart as Component,
        {
          props: { ...(paint(cartesian, color) as object), interactive: true },
        } as never
      ).container;
      await waitFor(() =>
        expect(bars.querySelector('.tx-chart-legend__symbol [stroke]')).not.toBeNull()
      );
      expect(bars.querySelector('rect[data-series]')?.getAttribute('fill')).toBe(color);
      expect(bars.querySelector('.tx-chart-legend__symbol [stroke]')?.getAttribute('stroke')).toBe(
        color
      );
      expect(bars.querySelector('[data-annotation-type="line"]')?.getAttribute('stroke')).toBe(
        color
      );
      const dots = render(
        exported.ScatterChart as Component,
        {
          props: paint({ ...text, points }, color),
        } as never
      ).container;
      expect(dots.querySelector('circle')?.getAttribute('fill')).toBe(color);
      cleanup();
    }
  });
});
