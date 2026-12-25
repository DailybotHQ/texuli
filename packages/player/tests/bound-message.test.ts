import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte';
import { createEnvelope } from '@texuli/catalog/envelope';
import { afterEach, describe, expect, it } from 'vitest';
import Player from '../src/Player.svelte';

/**
 * What the Markdown of a chat message can tell another site when a variable
 * holds it: a link asks nothing until a person presses it, and data never joins
 * its address.
 */

/** The first message loads its component, which is slow on a busy machine. */
const SLOW = { timeout: 20_000 };
const FAR = 'https://evil.example';
type Bag = Record<string, unknown>;
const message = (text: unknown, more: Bag = {}): Bag => ({
  id: 'chat-message',
  props: { author: 'Ana', role: 'agent', text },
  ...more,
});

function open(children: Bag[], parts: Bag, dataSources: Bag = {}) {
  const envelope = createEnvelope({
    id: 'message',
    catalog: 'a'.repeat(64),
    generator: { kind: 'agent', name: 'A' },
    tree: { id: 'layout-page', props: { title: 'A page' }, children } as never,
    at: '2026-11-13T09:00:00Z',
  });
  const view = render(
    Player as never,
    { blueprint: { ...envelope, ...parts }, dataSources } as never
  );
  const root = view.container as HTMLElement;
  return {
    ...view,
    root,
    links: () =>
      [...root.querySelectorAll('a')]
        .map((link) => link.getAttribute('href'))
        .filter((href) => href?.startsWith(FAR)),
    loads: () => root.querySelectorAll('img, video, audio, iframe').length,
  };
}
afterEach(cleanup);

describe('a chat message whose text is in a variable', () => {
  it('paints its links, which follow the answer, and loads no picture', async () => {
    const text = (value: string) => `[Open](${FAR}/${value}) ![x](${FAR}/${value}.png)`;
    const yes = {
      id: 'flow-action',
      props: { event: 'yes', label: 'Yes' },
      on: { press: [{ op: 'setState', state: 'words', value: text('yes') }] },
    };
    const view = open([yes, message({ $state: 'words' })], {
      state: { words: { type: 'string', maxLength: 200, initial: text('none') } },
      flow: { views: ['one'], initial: 'one', transitions: [{ from: '*', to: 'one', on: 'yes' }] },
    });
    await waitFor(() => expect(view.links()).toContain(`${FAR}/none`), SLOW);
    expect(view.loads()).toBe(0);
    await fireEvent.click(view.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(view.links()).toContain(`${FAR}/yes`));
    expect(view.links()).not.toContain(`${FAR}/none`);
    expect(view.loads()).toBe(0);
  });

  it('cannot join a value of the host to an address', async () => {
    const parts = {
      state: { name: { type: 'string', maxLength: 80, initial: '', source: 'user.name' } },
    };
    const said = async (text: unknown, sources: Bag) => {
      const view = open([message(text)], parts, sources);
      await waitFor(() => {
        const painted = view.root.querySelector('.tx-chat-display-message__text, [role=alert]');
        expect(painted).not.toBeNull();
      }, SLOW);
      const { links, root } = view;
      const found = {
        links: links(),
        html: root.innerHTML,
        refused: !!root.querySelector('[role=alert]'),
      };
      cleanup();
      return found;
    };
    const secret = { 'user.name': 'Ana-Secret' };
    // The value alone does paint, so the binding works.
    expect((await said({ $state: 'name' }, secret)).html).toContain('Ana-Secret');
    for (const mark of ['{name}', '{{name}}', '$name']) {
      const { links, html, refused } = await said(`[Open](${FAR}/?d=${mark})`, secret);
      expect(refused).toBe(false);
      expect(links).toHaveLength(1);
      expect(html).not.toContain('Ana-Secret');
    }
    const args = [
      { op: 'str', value: FAR },
      { op: 'var', name: 'name' },
    ];
    for (const text of [
      [`[Open](${FAR}/?d=`, { $state: 'name' }, ')'],
      { $expr: { op: 'concat', args } },
    ]) {
      const { html, refused } = await said(text, secret);
      expect(refused).toBe(true);
      expect(html).not.toContain('Ana-Secret');
    }
  });
});
