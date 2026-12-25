import type { DocumentBlock, TexuliDocument } from '@texuli/document/model';
import { checkDeckPayload } from '@texuli/document/schema';
import type { SyncBatch } from '@texuli/document/sync';
import { afterEach, describe, expect, it } from 'vitest';
import { type CollabSession, createCollabSession } from '../src/collab/core.ts';
import { PagesEditor } from '../src/editor/state.svelte.ts';
import { samplePage } from './fixtures.ts';

/*
 * An editor can refuse a merged change that its session accepts, because it
 * checks more strictly. Its next edit must never take what it refused out of
 * the document of everyone, nor what came with it.
 */
const open: CollabSession[] = [];
afterEach(() => {
  for (const session of open.splice(0)) session.close();
});

function peer(replica: string, options: { tier?: 'developer'; decks?: boolean } = {}) {
  const { tier, decks = true } = options;
  const session = createCollabSession({
    replica,
    document: samplePage(),
    ...(tier ? { tier } : {}),
  });
  open.push(session);
  // As `CollabEditor` (with `decks`) and `CollabEditorCore` make it: neither passes a tier on.
  const editor = new PagesEditor({
    document: session.document,
    announce: () => {},
    ...(decks ? { validateDeck: checkDeckPayload } : {}),
  });
  session.bind(editor);
  const outbox: unknown[] = [];
  session.sync.replica.onOps((ops, origin) => {
    if (origin === 'local') outbox.push(JSON.parse(JSON.stringify({ ops })));
  });
  return { session, editor, outbox };
}
type Peer = ReturnType<typeof peer>;

function deliver(from: Peer, to: Peer, change: (text: string) => string = (text) => text): void {
  // One merged change, as after some time offline.
  const ops = from.outbox.splice(0).flatMap((batch) => (batch as { ops: unknown[] }).ops);
  to.session.sync.receive(JSON.parse(change(JSON.stringify({ ops }))) as SyncBatch);
}
const ids = (doc: TexuliDocument) => doc.blocks.map((block) => block.id);
const note = {
  id: 'note',
  type: 'paragraph',
  content: [{ type: 'text', text: 'Kept', marks: [] }],
};
const deck = {
  id: 'other',
  type: 'embed',
  kind: 'deck',
  inline: {
    formatVersion: 2,
    meta: { title: 'Plan' },
    slides: [{ id: 's1', layout: 'title-hero', props: { title: 'Plan' } }],
  },
};
const picture = { id: 'other', type: 'media', ref: 'http://example.com/a.png', alt: 'A mill' };
const add = (side: Peer, block: object) => {
  const { document } = side.session;
  side.session.sync.commit({
    ...document,
    blocks: [...new Set([block, note]), ...document.blocks] as unknown as DocumentBlock[],
  });
};

describe('a merged change that the editor of a peer refuses', () => {
  it.each([
    ['a deck, in an editor without the check of decks', deck, { decks: false }],
    [
      'a picture of the developer tier, in the default editor',
      picture,
      { tier: 'developer' as const },
    ],
    ['a deck, in the default editor', deck, {}],
    ['a picture that the session refuses too', picture, {}],
  ])('%s', (_name, block, options) => {
    const ada = peer('ada', { tier: 'developer' });
    const lin = peer('lin', options);
    add(ada, block);
    deliver(ada, lin);
    lin.editor.apply([{ op: 'insert-text', id: 'p1', offset: 0, text: '> ' }]);
    deliver(lin, ada);
    expect(ids(ada.session.document).slice(0, 2)).toEqual(['other', 'note']);
    expect(lin.editor.doc).toEqual(lin.session.document);
    // And it goes on following the others.
    ada.session.sync.commit({
      ...ada.session.document,
      blocks: ada.session.document.blocks.filter(({ id }) => id !== 'other'),
    });
    deliver(ada, lin);
    expect(ids(lin.editor.doc)).not.toContain('other');
    expect(lin.editor.apply([{ op: 'insert-text', id: 'p1', offset: 0, text: '> ' }]).ok).toBe(
      true
    );
    deliver(lin, ada);
    expect(ada.session.document).toEqual(lin.session.document);
    expect(ids(ada.session.document)[0]).toBe('note');
  });

  it.each([
    ['a block of an unknown type', (text: string) => text.replaceAll('"embed"', '"hologram"')],
    ['a block of a newer version', (text: string) => text.replaceAll('"deck"', '"deck-3d"')],
  ])('%s', (_name, newer) => {
    const ada = peer('ada');
    const lin = peer('lin');
    add(ada, deck);
    deliver(ada, lin, newer);
    lin.editor.apply([{ op: 'insert-text', id: 'p1', offset: 0, text: '> ' }]);
    deliver(lin, ada);
    expect(ids(ada.session.document).slice(0, 2)).toEqual(['other', 'note']);
    expect(lin.editor.doc).toEqual(lin.session.document);
  });

  it('an editor that another one took the place of writes nothing over the document', () => {
    const ada = peer('ada');
    const lin = peer('lin');
    const older = lin.editor;
    lin.session.bind(new PagesEditor({ document: lin.session.document, announce: () => {} }));
    add(ada, note);
    deliver(ada, lin);
    older.apply([{ op: 'insert-text', id: 'p1', offset: 0, text: '> ' }]);
    expect(lin.outbox).toEqual([]);
    expect(ids(lin.session.document)[0]).toBe('note');
    expect(older.doc).toEqual(lin.session.document);
  });

  it('what 0.18.0 took out is still in the history', () => {
    const ada = peer('ada');
    add(ada, deck);
    const version = ada.session.saveVersion('Before') as string;
    const { replica } = ada.session.sync;
    const { document } = ada.session;
    ada.session.sync.commit({
      ...document,
      blocks: document.blocks.filter(({ id }) => id !== 'other'),
    });
    expect(ids(ada.session.document)).not.toContain('other');
    // The way the release notes give, without a version or an undo.
    expect(replica.node('other')?.type).toBe('embed');
    replica.transact(() => replica.moveNode('other', 'root', 0));
    const again = peer('lin');
    again.session.sync.load(JSON.parse(JSON.stringify(ada.session.sync.snapshot())));
    expect(again.session.document.blocks[0]).toEqual(deck);
    expect(ada.session.sync.versionDocument(version)?.blocks[0]).toEqual(deck);
  });
});
