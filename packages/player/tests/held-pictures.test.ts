import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
import { createEnvelope } from '@texuli/catalog/envelope';
import { afterEach, describe, expect, it } from 'vitest';
import { heldPictures } from '../src/held-pictures.ts';
import Player from '../src/Player.svelte';

/** A picture of another site may not tell that site what a value of the page is. */

type Bag = Record<string, unknown>;
const FAR = 'https://evil.example';
const page = (...children: Bag[]): Bag => ({
  id: 'layout-page',
  props: { title: 'A page' },
  children,
});
const picture = (src: unknown, more: Bag = {}): Bag => ({
  id: 'media-image',
  props: { alt: 'A chart', src },
  ...more,
});
const over = (value: number) => ({
  op: 'gt',
  left: { op: 'var', name: 'salary' },
  right: { op: 'num', value },
});
const SALARY = {
  salary: { type: 'number', min: 0, max: 1_000_000, initial: 0, source: 'user.salary' },
};
const PIC = { pic: { type: 'string', maxLength: 200, initial: `${FAR}/none.png` } };
const FLOW = {
  views: ['one', 'two'],
  initial: 'one',
  transitions: [
    { from: 'one', to: 'two', on: 'next' },
    { from: '*', to: 'one', on: 'yes' },
  ],
};

function open(tree: Bag, parts: Bag = {}, props: Bag = {}) {
  const envelope = createEnvelope({
    id: 'pictures',
    catalog: 'a'.repeat(64),
    generator: { kind: 'agent', name: 'A' },
    tree: tree as never,
    at: '2026-11-13T09:00:00Z',
  });
  const view = render(
    Player as never,
    {
      blueprint: { ...envelope, ...parts },
      dataSources: { 'user.salary': 70_000 },
      ...props,
    } as never
  );
  const root = view.container as HTMLElement;
  return {
    ...view,
    root,
    asked: () => [...root.querySelectorAll('img')].map((image) => image.getAttribute('src')),
    buttons: () => [
      ...root.querySelectorAll<HTMLButtonElement>('[data-tx-player-held-picture] button'),
    ],
    painted: () =>
      waitFor(() => {
        expect(root.querySelector('[data-tx-player-skeleton]')).toBeNull();
        expect(root.querySelector('img, [data-tx-player-held-picture]')).not.toBeNull();
      }),
  };
}

afterEach(cleanup);

describe('pictures of another site', () => {
  it('one that nothing decides loads as before', async () => {
    const view = open(page(picture(`${FAR}/a.png`)));
    await view.painted();
    expect(view.asked()).toEqual([`${FAR}/a.png`]);
    expect(view.buttons()).toEqual([]);
  });

  it('one under a condition waits, also far below it, and a press loads it', async () => {
    const view = open(
      page(
        { id: 'layout-stack', when: over(50_000), children: [picture(`${FAR}/paid.png`)] },
        picture(`${FAR}/less.png`, { when: over(90_000) })
      ),
      { state: SALARY }
    );
    await view.painted();
    expect(view.asked()).toEqual([]);
    expect(view.root.textContent).toContain('A chart');
    const [button] = view.buttons();
    expect(button?.textContent).toBe('Show picture from evil.example');
    await fireEvent.click(button as HTMLButtonElement);
    await waitFor(() => expect(view.asked()).toEqual([`${FAR}/paid.png`]));
  });

  it('a press allows what is on screen, and a later picture asks again', async () => {
    const view = open(
      page(
        picture(`${FAR}/a.png`, { when: over(50_000) }),
        picture(`${FAR}/b.png`, { when: over(90_000) })
      ),
      { state: SALARY }
    );
    await view.painted();
    await fireEvent.click(view.buttons()[0] as HTMLButtonElement);
    await waitFor(() => expect(view.asked()).toEqual([`${FAR}/a.png`]));
    await view.rerender({ dataSources: { 'user.salary': 95_000 } } as never);
    await waitFor(() => expect(view.buttons()).toHaveLength(1));
    expect(view.asked()).toEqual([`${FAR}/a.png`]);
  });

  it('an address in a variable waits, and asks again when it changes', async () => {
    const yes = {
      id: 'flow-action',
      props: { event: 'yes', label: 'Yes' },
      on: { press: [{ op: 'setState', state: 'pic', value: `${FAR}/yes.png` }] },
    };
    const view = open(page(yes, picture({ $state: 'pic' })), { state: PIC, flow: FLOW });
    await view.painted();
    expect(view.asked()).toEqual([]);
    await fireEvent.click(view.buttons()[0] as HTMLButtonElement);
    await waitFor(() => expect(view.asked()).toEqual([`${FAR}/none.png`]));
    await fireEvent.click(view.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(view.asked()).toEqual([]));
    expect(view.buttons()).toHaveLength(1);
  });

  it('a picture on a later step loads as before', async () => {
    const step = (name: string, ...children: Bag[]) => ({
      id: 'flow-view',
      props: { name, label: name },
      children,
    });
    const view = open(
      page(
        step('one', { id: 'flow-action', props: { event: 'next', label: 'Next' } }),
        step('two', picture(`${FAR}/two.png`))
      ),
      { flow: FLOW }
    );
    await fireEvent.click(await view.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(view.asked()).toEqual([`${FAR}/two.png`]));
  });

  it.each([
    [
      'data-timeline',
      'zoom',
      { tasks: [{ id: 'a', title: 'A', start: '2026-01-01', end: '2026-01-05' }] },
    ],
    [
      'data-calendar',
      'view',
      {
        events: [
          { id: 'a', title: 'A', start: '2026-01-01T09:00:00Z', end: '2026-01-01T10:00:00Z' },
        ],
      },
    ],
  ])('a value of the host moves %s and runs no action; a press does', async (id, prop, data) => {
    const moves: string[] = [];
    const control = {
      id,
      props: { label: 'Plan', ...data, [prop]: { $data: 'user.mode' } },
      on: { change: [{ op: 'flowGo', event: 'next' }] },
    };
    const view = open(
      page(control, { id: 'flow-view', props: { name: 'one', label: 'one' }, children: [] }),
      { flow: FLOW },
      {
        dataSources: { 'user.mode': 'week' },
        onFlowChange: (change: { to: string }) => moves.push(change.to),
      }
    );
    const pressed = (name: string) =>
      view.getByRole('button', { name }).getAttribute('aria-pressed') ??
      view.getByRole('button', { name }).getAttribute('aria-current');
    await view.findByRole('button', { name: 'Day' }, { timeout: 20_000 });
    await waitFor(() => expect(pressed('Week')).toBe('true'));
    await view.rerender({ dataSources: { 'user.mode': 'month' } } as never);
    await waitFor(() => expect(pressed('Month')).toBe('true'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(moves).toEqual([]);
    await fireEvent.click(view.getByRole('button', { name: 'Day' }));
    await waitFor(() => expect(moves).toEqual(['two']));
  });

  it('the host lists what loads; everything else waits, and a variable never loads', async () => {
    const tree = page(
      picture('https://images.example.com/a.png', { when: over(50_000) }),
      picture(`${FAR}/b.png`),
      picture({ $state: 'pic' })
    );
    const view = open(
      tree,
      { state: { ...SALARY, ...PIC } },
      { addressOrigins: ['https://images.example.com'] }
    );
    await view.painted();
    await waitFor(() => expect(view.asked()).toEqual(['https://images.example.com/a.png']));
    expect(view.buttons()).toHaveLength(1);
    expect(view.root.querySelectorAll('[data-tx-player-held-picture]')).toHaveLength(2);
  });

  it('a developer blueprint loads what it says', async () => {
    const tree = page(picture(`${FAR}/paid.png`, { when: over(50_000) }));
    const view = open(tree, { state: SALARY }, { tier: 'developer' });
    await view.painted();
    expect(view.asked()).toEqual([`${FAR}/paid.png`]);
  });
});

describe('what is found', () => {
  const held = (id: string, painted: Bag, written: Bag = painted, more: Bag = {}, policy = {}) =>
    heldPictures({ id, path: '0', props: painted }, [{ id, props: written, ...more }], {
      pageOrigin: 'https://app.example',
      ...policy,
    }).map(({ address }) => address);
  const when = { when: over(1) };

  it('every name a picture has, and each address of a set', () => {
    const set = `${FAR}/1.png 1x, ${FAR}/2.png 2x`;
    expect(held('media-image', { srcset: set }, undefined, when)).toEqual([
      `${FAR}/1.png`,
      `${FAR}/2.png`,
    ]);
    const message = { items: [{ author: { avatarUrl: `${FAR}/a.png` } }] };
    expect(held('chat-messages', message, undefined, when)).toEqual([`${FAR}/a.png`]);
    const nodes = { nodes: [{ props: { badge: `${FAR}/a.png` } }] };
    expect(held('workflow-graph', nodes, undefined, when)).toEqual([`${FAR}/a.png`]);
    expect(held('blocks-text', { href: `${FAR}/a` }, undefined, when)).toEqual([]);
  });

  it('every address of a srcset, a picture of a document and one of a canvas', () => {
    const near = ['https://images.example.com'];
    const srcset = `${near[0]}/a.png 1x, ${FAR}/b.png 2x`;
    expect(held('media-image', { srcset }, undefined, when, { addressOrigins: near })).toEqual([
      `${FAR}/b.png`,
    ]);
    const sly = `${near[0]},x@evil.example/a.png 1x`;
    expect(held('media-image', { srcset: sly }, undefined, when, { addressOrigins: near })).toEqual(
      [sly.slice(0, -3)]
    );
    const doc = {
      blocks: [
        { type: 'media', ref: `${FAR}/c.png` },
        { type: 'page-link', ref: 'page:intro' },
      ],
    };
    expect(held('document', { doc }, undefined, when)).toEqual([`${FAR}/c.png`]);
    const canvas = { shapes: [{ ref: `${FAR}/d.png` }, { ref: 'photo-1' }] };
    expect(held('canvas', { canvas }, undefined, when)).toEqual([`${FAR}/d.png`]);
  });

  it('nothing of the page itself, of the document itself or of the host', () => {
    expect(held('media-image', { src: '/a.png' }, undefined, when)).toEqual([]);
    expect(held('media-image', { src: 'data:image/png;base64,AAAA' }, undefined, when)).toEqual([]);
    expect(held('avatar', { src: `${FAR}/a.png` }, { src: { $data: 'user.photo' } })).toEqual([]);
    const items = [{ src: `${FAR}/a.png` }];
    expect(held('media-gallery', { items }, { items: { $source: 'photos' } })).toEqual([]);
  });

  it('one whose node or value is not in the blueprint as written', () => {
    expect(held('media-image', { src: `${FAR}/a.png` }, { src: `${FAR}/b.png` })).toHaveLength(1);
    const lost = { id: 'media-image', path: '0.children.4', props: { src: `${FAR}/a.png` } };
    expect(heldPictures(lost, [{ id: 'x' }], {})).toHaveLength(1);
  });

  it('a page picture only when the host lists origins without it', () => {
    expect(held('media-image', { src: '/a.png' }, undefined, {}, { addressOrigins: [] })).toEqual([
      '/a.png',
    ]);
  });
});
