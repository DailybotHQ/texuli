/** The functions a CSS color is written with; any other function is refused. */
const FUNCTIONS =
  /^(?:rgba?|hsla?|hwb|(?:ok)?(?:lab|lch)|color(?:-mix)?|light-dark|contrast-color|device-cmyk|var|calc|min|max|clamp|)$/i;

/**
 * A color from props or data, or `undefined` when it holds anything besides a
 * color: another function, an escape, a comment, a string or a second
 * declaration. The caller then paints the color of the theme. Internal to the package.
 */
export function safeMarkColor(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 1000) return undefined;
  if (/[\\;:{}<>"'`!@]|\/\*/.test(value)) return undefined;
  for (const [, name = ''] of value.matchAll(/([^\s(),/*+]*)\s*\(/g))
    if (!FUNCTIONS.test(name)) return undefined;
  return value;
}
