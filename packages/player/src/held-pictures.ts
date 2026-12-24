/**
 * Pictures of another site that an untrusted blueprint may not load by itself.
 * Loading one tells that site something, so one that a value decides (a `when`,
 * a bound prop) or whose address is in a variable could tell what the value is.
 * It waits for a person to ask for it. With the host's `addressOrigins`, every
 * picture of an origin that is not in the list waits, and one whose address is
 * in a variable never loads.
 */

type Bag = Readonly<Record<string, unknown>>;

export interface HeldPicture {
  readonly address: string;
  /** The site a person allows, or `null` when they cannot. */
  readonly origin: string | null;
}

export interface PicturePolicy {
  readonly addressOrigins?: readonly string[] | undefined;
  /** The origin of the page: its own pictures are not another site's. */
  readonly pageOrigin?: string | undefined;
}

const isBag = (value: unknown): value is Bag =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const MAX_DEPTH = 64;

const LOADS =
  /(src|srcset|srcdark|poster|(avatar|image|img|photo|picture|thumb|thumbnail|icon|logo|cover|video|audio)ur[il])$/;

/**
 * Whether a member of a component loads by itself. A few names are a picture
 * in some components only: the `avatar` of a quote, the `ref` of a picture in a
 * document or a canvas, and any address in a node of a workflow.
 */
function loads(id: string, key: string, value: string, owner: unknown): boolean {
  const name = key.toLowerCase();
  if (LOADS.test(name)) return true;
  if (key === 'avatar') return id.startsWith('blocks-') && !value.startsWith('avatar:');
  // The `ref` of a page link or a component names something of the host.
  if (key === 'ref' && id === 'document') return isBag(owner) && owner.type === 'media';
  if (key === 'ref' && id === 'canvas') return /[:/\\]/.test(value);
  if (!id.startsWith('workflow') || /(href|url)$/.test(name)) return false;
  return /^\s*https?:\/\/\S+\s*$/i.test(value);
}

/** Every address in a value: a `srcset` holds several, read as a browser reads them. */
function addressesOf(key: string, value: string): string[] {
  if (!key.toLowerCase().endsWith('srcset')) return [value];
  const found: string[] = [];
  let rest = value;
  for (;;) {
    rest = rest.replace(/^[\s,]+/, '');
    const url = /^\S+/.exec(rest)?.[0];
    if (url === undefined) return found;
    rest = rest.slice(url.length);
    found.push(url.replace(/,+$/, ''));
    // A comma right after the address ends the candidate; otherwise the next one does.
    if (!url.endsWith(',')) rest = rest.includes(',') ? rest.slice(rest.indexOf(',')) : '';
  }
}

/** The origin an address asks, `undefined` when it asks none (`data:`). */
function originOf(address: string, pageOrigin?: string): string | undefined {
  const base = pageOrigin ?? 'https://page.invalid';
  try {
    const url = new URL(address, base);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

const listed = (origin: string, origins: readonly string[]): boolean =>
  origins.some((entry) => originOf(entry) === origin);

const isBound = (value: unknown): boolean =>
  isBag(value) && ['$state', '$data', '$source'].some((key) => Object.hasOwn(value, key));

function holdsBound(value: unknown, depth = 0): boolean {
  if (depth > MAX_DEPTH || isBound(value)) return true;
  if (typeof value !== 'object' || value === null) return false;
  return Object.values(value).some((entry) => holdsBound(entry, depth + 1));
}

/** The roots a blueprint is written with: a tree, a list of trees, or an envelope, maybe as text. */
export function writtenRoots(blueprint: unknown): readonly unknown[] {
  let value = blueprint;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (isBag(value) && Object.hasOwn(value, 'format')) value = value.tree;
  return Array.isArray(value) ? value : [value];
}

/** The written node at a paint path (`0.children.1`), and whether a value decides that it shows. */
function writtenNode(
  roots: readonly unknown[],
  path: string
): { node: Bag; decided: boolean } | null {
  let node: unknown = roots[Number(path.split('.')[0])];
  let decided = false;
  for (const index of path.split('.children.').slice(1)) {
    if (!isBag(node) || !Array.isArray(node.children)) return null;
    const props = isBag(node.props) ? node.props : {};
    decided ||=
      node.when !== undefined ||
      node.bind !== undefined ||
      typeof props.state === 'string' ||
      holdsBound(props);
    node = node.children[Number(index)];
  }
  if (!isBag(node)) return null;
  const own = Object.entries(isBag(node.props) ? node.props : {}).some(
    ([name, value]) => name !== 'alt' && !LOADS.test(name.toLowerCase()) && holdsBound(value)
  );
  return { node, decided: decided || own || node.when !== undefined };
}

/** Where a painted value comes from: written there, given by the host, or anything else. */
function sourceAt(
  props: unknown,
  at: readonly string[],
  value: string
): 'written' | 'host' | 'else' {
  let written = props;
  for (const key of at) {
    if (
      isBag(written) &&
      ['$data', '$source'].some((name) => Object.hasOwn(written as Bag, name))
    ) {
      return 'host';
    }
    if (typeof written !== 'object' || written === null || !Object.hasOwn(written, key)) {
      return 'else';
    }
    written = (written as Bag)[key];
  }
  if (isBag(written)) return Object.hasOwn(written, '$data') ? 'host' : 'else';
  return written === value ? 'written' : 'else';
}

/**
 * The pictures of a node that wait, from its painted props and the blueprint
 * as written. A node that is not found there counts as decided by a value.
 */
export function heldPictures(
  node: { readonly id: string; readonly path: string; readonly props: Bag },
  roots: readonly unknown[],
  policy: PicturePolicy
): readonly HeldPicture[] {
  const found: { address: string; at: readonly string[]; value: string }[] = [];
  const walk = (value: unknown, at: readonly string[], owner: unknown) => {
    if (at.length > MAX_DEPTH) return;
    if (typeof value === 'string') {
      // A list of addresses belongs to the name that holds it.
      const key = at.findLast((step) => !/^\d+$/.test(step)) ?? '';
      if (loads(node.id, key, value, owner)) {
        for (const address of addressesOf(key, value)) found.push({ address, at, value });
      }
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, entry] of Object.entries(value)) walk(entry, [...at, key], value);
  };
  walk(node.props, [], undefined);
  if (found.length === 0) return [];
  const written = writtenNode(roots, node.path);
  const strict = policy.addressOrigins !== undefined;
  const held: HeldPicture[] = [];
  for (const { address, at, value } of found) {
    const origin = originOf(address, policy.pageOrigin);
    if (origin === undefined || listed(origin, policy.addressOrigins ?? [])) continue;
    const own = origin === (policy.pageOrigin ?? 'https://page.invalid');
    if (own && !strict) continue;
    const from = written ? sourceAt(written.node.props, at, value) : 'else';
    if (from === 'host') continue;
    if (from === 'written' && !strict && written?.decided === false) continue;
    held.push({ address, origin: strict && from === 'else' ? null : origin });
  }
  return held;
}
