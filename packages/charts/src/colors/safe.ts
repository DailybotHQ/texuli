/** The functions a CSS color is written with; any other function is refused. */
const FUNCTIONS =
  /^(?:rgba?|hsla?|hwb|(?:ok)?(?:lab|lch)|color(?:-mix)?|light-dark|contrast-color|device-cmyk|var|calc|min|max|clamp|)$/i;

/** A gradient or a pattern of the same page; it asks for no address. */
const LOCAL = /^url\(#[\w-]{1,100}\)$/;

/**
 * A color from props or data, or `undefined` when it holds anything besides a
 * color: another function, an escape, a comment, a string or a second
 * declaration. A gradient of the page, `url(#name)`, is kept. For `undefined`
 * the caller paints the color of the theme. Internal to the package.
 */
export function safeMarkColor(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 256) return undefined;
  if (LOCAL.test(value)) return value;
  if (/[\\;:{}<>"'`!@]|\/\*/.test(value)) return undefined;
  for (const [, name = ''] of value.matchAll(/([^\s(),/*+]*)\s*\(/g))
    if (!FUNCTIONS.test(name)) return undefined;
  return value;
}
