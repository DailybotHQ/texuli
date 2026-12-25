import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/*
 * A form without a method sends its named fields in the address of the page
 * when somebody presses Enter before the script is there.
 */
it('every form of the packages says how it is sent', () => {
  const files = execFileSync('git', ['ls-files', 'packages/*.svelte'], { encoding: 'utf8' })
    .split('\n')
    .filter((file) => file && !file.includes('/tests/'));
  // The attributes come first, before any handler that has a `>` of its own.
  const forms = files.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/<form(?=\s)([^>]*)/g)]
      .filter(([, attributes]) => attributes?.includes('='))
      .map(([, attributes]) => ({ file, method: /\smethod=/.test(attributes ?? '') }))
  );
  expect(forms.length).toBeGreaterThan(8);
  expect(forms.filter(({ method }) => !method).map(({ file }) => file)).toEqual([]);
});
