import { cleanup, render } from '@testing-library/svelte';
import { afterEach, expect, it } from 'vitest';
import { Form } from '../src/components/field/index.ts';

afterEach(cleanup);

// Without its script, a form with no method sends its named fields in the address of the page.
it.each([
  [{}, 'dialog', null],
  [{ action: '/search' }, null, '/search'],
  [{ method: 'post' }, 'post', null],
  [{ action: '/search', method: 'get' }, 'get', '/search'],
] as const)('Form with %o is sent with %s', (given, method, action) => {
  const { container } = render(Form, { props: { ...given } });
  const form = container.querySelector('form');
  expect(form?.getAttribute('method')).toBe(method);
  expect(form?.getAttribute('action')).toBe(action);
});
