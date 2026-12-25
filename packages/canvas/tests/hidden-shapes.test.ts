// @vitest-environment node
/*
 * What a session cannot show (a picture of another URL tier, a shape of a
 * newer version) is not on its canvas. That is no removal: the edits of that
 * person must leave it for everyone else.
 */
import { createReplica, type SyncOp } from '@texuli/document/sync';
import { describe, expect, it } from 'vitest';
import { CanvasController, DEFAULT_CANVAS_LABELS, syncBackend } from '../src/editor/index.ts';
import {
  type CanvasDocument,
  type CanvasShape,
  createCanvas,
  deleteOps,
  groupOps,
  indexShapes,
  moveOps,
  reorderOps,
  reparentOps,
  ungroupOps,
} from '../src/model/index.ts';
import {
  CANVAS_NODE_TYPES,
  type CanvasSync,
  canvasSeedOperations,
  createCanvasSync,
} from '../src/sync/index.ts';

const rect = (id: string, x = 0) =>
  ({ id, type: 'rect', x, y: 0, width: 40, height: 40 }) as CanvasShape;
/** Only the `developer` tier shows it. */
const picture = {
  id: 'pic',
  type: 'image',
  x: 80,
  y: 0,
  width: 40,
  height: 40,
  ref: 'http://example.com/mill.png',
  alt: 'A mill',
} as CanvasShape;

const start = (): CanvasDocument => ({ ...createCanvas(), shapes: [rect('a'), rect('b', 200)] });
const ids = (sync: CanvasSync) => sync.canvas.shapes.map((shape) => shape.id);

/** Ada shows every picture, Lin only what the default tier allows. */
function pair(canvas = start(), lins: 'developer' | 'untrusted' = 'untrusted') {
  const ada = createCanvasSync({ replica: 'ada', canvas, trust: 'developer' });
  const lin = createCanvasSync({ replica: 'lin', canvas, trust: lins });
  const queues = new Map<CanvasSync, SyncOp[]>([
    [ada, []],
    [lin, []],
  ]);
  for (const [sync, queue] of queues)
    sync.replica.onOps((ops, origin) => {
      if (origin === 'local') queue.push(...JSON.parse(JSON.stringify(ops)));
    });
  const exchange = () => {
    const [a, l] = [queues.get(ada)?.splice(0) ?? [], queues.get(lin)?.splice(0) ?? []];
    if (a.length > 0) lin.receive({ ops: a });
    if (l.length > 0) ada.receive({ ops: l });
    expect(lin.replica.toJSON()).toEqual(ada.replica.toJSON());
  };
  return { ada, lin, exchange };
}

const add = (sync: CanvasSync, shape: CanvasShape, index = 1, parent: string | null = null) =>
  expect(sync.apply([{ op: 'add', shape, parent, index }]).ok).toBe(true);
const move = (sync: CanvasSync, id: string) =>
  expect(sync.apply(moveOps(sync.canvas, [id], { x: 8, y: 0 })).ok).toBe(true);
const editor = (sync: CanvasSync) =>
  new CanvasController({
    backend: syncBackend(sync),
    labels: DEFAULT_CANVAS_LABELS,
    announce: () => {},
  });

describe('what a canvas session cannot show', () => {
  it('stays for the others, in its place, when this person edits', () => {
    const { ada, lin, exchange } = pair();
    add(ada, picture);
    exchange();
    expect(ids(lin)).toEqual(['a', 'b']);
    move(lin, 'a');
    add(lin, rect('c', 300), 2);
    expect(lin.apply(reorderOps(lin.canvas, ['a'], 'front')).ok).toBe(true);
    exchange();
    expect(ids(lin)).toEqual(['b', 'c', 'a']);
    expect(ids(ada).filter((id) => id !== 'pic')).toEqual(['b', 'c', 'a']);
    expect(indexShapes(ada.canvas).get('pic')?.shape).toEqual(picture);
  });

  it('stays when this person commits a whole canvas', () => {
    const { ada, lin, exchange } = pair();
    add(ada, picture);
    exchange();
    expect(lin.commit({ ...lin.canvas, shapes: [rect('b', 240), rect('c')] })).toBe(true);
    exchange();
    expect(ids(ada).sort()).toEqual(['b', 'c', 'pic']);
  });

  it('stays with a field of a newer version, and keeps the field', () => {
    const { ada, lin, exchange } = pair();
    add(ada, rect('new', 80));
    ada.replica.setProp('new', 'tilt3d', 12);
    exchange();
    expect(ids(lin)).toEqual(['a', 'b']);
    move(lin, 'a');
    exchange();
    expect(ada.replica.attached('new')).toBe(true);
    expect(ada.replica.node('new')?.props).toMatchObject({ x: 80, tilt3d: 12 });
  });

  it('stays when its kind is of a newer version', () => {
    const newer = createReplica({ replica: 'newer', types: [...CANVAS_NODE_TYPES, 'star'] });
    newer.receive({ ops: canvasSeedOperations(start()) });
    const lin = createCanvasSync({ replica: 'lin', canvas: start() });
    newer.transact(() => newer.insertNode('star', 'root', 1, { id: 'star', props: { x: 80 } }));
    lin.receive({ ops: JSON.parse(JSON.stringify(newer.snapshot().ops)) });
    expect(ids(lin)).toEqual(['a', 'b']);
    move(lin, 'a');
    expect(lin.apply(deleteOps(lin.canvas, ['b'])).ok).toBe(true);
    newer.receive({ ops: JSON.parse(JSON.stringify(lin.replica.snapshot().ops)) });
    expect(newer.children()).toEqual(['a', 'star']);
    expect(newer.node('star')?.props).toEqual({ x: 80 });
  });

  it('keeps the connectors and the metadata that this person cannot see', () => {
    const { ada, lin, exchange } = pair();
    add(ada, picture);
    const connector = { id: 'wire', from: { shape: 'a' }, to: { shape: 'pic' } };
    expect(ada.apply([{ op: 'connect', connector }]).ok).toBe(true);
    ada.replica.setProp('root', 'title', 'Plan');
    ada.replica.setProp('root', 'locale', { of: 'a newer version' });
    exchange();
    expect(lin.canvas.connectors).toEqual([]);
    expect(lin.canvas.meta).toBeUndefined();
    move(lin, 'a');
    exchange();
    expect(ada.canvas.connectors).toEqual([connector]);
    expect(ada.replica.node('root')?.props).toMatchObject({
      title: 'Plan',
      locale: { of: 'a newer version' },
    });
  });

  it('stays when the group that holds it goes, and goes with a frame that is removed', () => {
    const inside = (type: 'group' | 'frame') => {
      const all = pair();
      if (type === 'group')
        expect(all.ada.apply(groupOps(all.ada.canvas, ['a', 'b'], 'g')).ok).toBe(true);
      else {
        add(all.ada, { ...rect('g'), type: 'frame', width: 400, children: [] } as CanvasShape, 0);
        expect(all.ada.apply(reparentOps(all.ada.canvas, ['a', 'b'], 'g')).ok).toBe(true);
      }
      add(all.ada, picture, 1, 'g');
      all.exchange();
      return all;
    };
    const kept = inside('group');
    expect(kept.lin.apply(ungroupOps(kept.lin.canvas, 'g')).ok).toBe(true);
    kept.exchange();
    expect(ids(kept.ada).sort()).toEqual(['a', 'b', 'pic']);

    const emptied = inside('group');
    expect(emptied.lin.apply(deleteOps(emptied.lin.canvas, ['a'])).ok).toBe(true);
    expect(emptied.lin.apply(deleteOps(emptied.lin.canvas, ['b'])).ok).toBe(true);
    emptied.exchange();
    expect(ids(emptied.ada)).toEqual(['pic']);

    const gone = inside('frame');
    expect(gone.lin.apply(deleteOps(gone.lin.canvas, ['g'])).ok).toBe(true);
    gone.exchange();
    expect(ids(gone.ada)).toEqual([]);
  });

  it('survives edits of both people, undo and redo', () => {
    const { ada, lin, exchange } = pair();
    add(ada, picture);
    exchange();
    for (let round = 0; round < 5; round += 1) {
      move(ada, 'pic');
      move(lin, 'a');
      exchange();
      expect(lin.undo()).toBe(true);
      exchange();
      expect(lin.redo()).toBe(true);
      move(ada, 'b');
      exchange();
    }
    expect(indexShapes(ada.canvas).get('pic')?.shape).toMatchObject({ x: 120 });
    // Only a person who sees it removes it, and can take that back.
    expect(ada.apply(deleteOps(ada.canvas, ['pic'])).ok).toBe(true);
    exchange();
    expect(ids(ada)).toEqual(['a', 'b']);
    ada.undo();
    exchange();
    expect(ids(ada)).toEqual(['a', 'pic', 'b']);
  });

  it('is not overwritten by a new shape with its id', () => {
    const { ada, lin, exchange } = pair();
    add(ada, { ...picture, id: 's-3' } as CanvasShape);
    exchange();
    const refused = lin.apply([
      ...moveOps(lin.canvas, ['a'], { x: 8, y: 0 }),
      { op: 'add', shape: rect('s-3'), parent: null },
    ]);
    expect(refused).toMatchObject({ ok: false, error: { code: 'duplicate-id', index: 1 } });
    expect(lin.commit({ ...lin.canvas, shapes: [...lin.canvas.shapes, rect('s-3')] })).toBe(false);
    // The editor takes an id that nobody holds.
    expect(
      editor(lin).add({ type: 'ellipse', x: 0, y: 0, width: 9, height: 9 } as never)
    ).toBeTruthy();
    exchange();
    expect(ada.canvas.shapes).toHaveLength(4);
    expect(indexShapes(ada.canvas).get('s-3')?.shape.type).toBe('image');
  });

  it('a removed shape is still removed, and an old canvas can come back', () => {
    const { ada, lin, exchange } = pair();
    const before = lin.canvas;
    expect(lin.apply(deleteOps(lin.canvas, ['b'])).ok).toBe(true);
    exchange();
    expect(ids(ada)).toEqual(['a']);
    expect(lin.commit(before)).toBe(true);
    exchange();
    expect(ids(ada)).toEqual(['a', 'b']);
  });
});

describe('two people who draw at the same moment', () => {
  it('get two shapes, two groups and two copies', () => {
    const { ada, lin, exchange } = pair(start(), 'developer');
    const [adas, lins] = [editor(ada), editor(lin)];
    const box = { x: 0, y: 0, width: 40, height: 40 };
    expect(adas.add({ type: 'rect', ...box, text: 'Ada' } as never)).toBeTruthy();
    expect(lins.add({ type: 'ellipse', ...box, text: 'Lin' } as never)).toBeTruthy();
    adas.duplicate();
    lins.duplicate();
    exchange();
    const texts = ada.canvas.shapes.map((shape) => ('text' in shape ? shape.text : ''));
    expect(texts.filter((text) => text === 'Ada')).toHaveLength(2);
    expect(texts.filter((text) => text === 'Lin')).toHaveLength(2);
    expect(lin.canvas).toEqual(ada.canvas);
  });
});
