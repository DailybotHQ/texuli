/** What `FormBuilder` does not edit goes back to the host as it was. */
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { FormBuilder } from '../src/builder/index.ts';
import type { FormSchema } from '../src/model/index.ts';

afterEach(() => cleanup());

const yes = { op: 'bool', value: true } as const;
const full = {
  title: 'Sign-up',
  description: 'For the spring event.',
  submitLabel: 'Join',
  rules: [{ id: 'sure', test: yes, message: 'Confirm the details.' }],
  newerMember: { kept: [1, 2] },
  fields: [
    {
      name: 'size',
      type: 'select',
      label: 'Size',
      help: 'Of the shirt',
      options: [
        { value: 's', label: 'Small', description: 'Up to 90 cm' },
        { value: 'm', label: 'Medium', description: 'Up to 100 cm' },
      ],
      when: { show: yes, require: yes, enable: yes },
      newerField: 7,
    },
    { name: 'note', type: 'text', label: 'Note' },
  ],
} as unknown as FormSchema;

function open(schema: FormSchema = full) {
  const given: FormSchema[] = [];
  const view = render(FormBuilder, {
    props: { schema, onChange: (next: FormSchema) => given.push(next) },
  });
  return { ...view, last: () => given.at(-1) as FormSchema };
}
const type = (label: RegExp | string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });

describe('FormBuilder', () => {
  it('gives back everything but the title when the title changes', async () => {
    const { last } = open();
    await type('Form title', 'Summer');
    expect(last()).toEqual({ ...full, title: 'Summer' });
  });

  it('gives back everything but the field when a field changes, moves or goes', async () => {
    const { last } = open();
    await type(/^Label/, 'Shirt');
    const shirt = { ...full.fields?.[0], label: 'Shirt' };
    expect(last()).toEqual({ ...full, fields: [shirt, full.fields?.[1]] });
    await fireEvent.click(screen.getByRole('button', { name: 'Move Shirt down' }));
    expect(last()).toEqual({ ...full, fields: [full.fields?.[1], shirt] });
    await fireEvent.click(screen.getByRole('button', { name: 'Remove Note' }));
    expect(last()).toEqual({ ...full, fields: [shirt] });
  });

  it('keeps what the inspector does not show of options and conditions', async () => {
    const { last } = open();
    await type(/^Options/, 's|S\nm|');
    await type(/^Options/, 's|S\nm|M\nl|Large');
    expect(last().fields?.[0]?.options).toEqual([
      { value: 's', label: 'S', description: 'Up to 90 cm' },
      { value: 'm', label: 'M', description: 'Up to 100 cm' },
      { value: 'l', label: 'Large' },
    ]);
    await type(/^Show condition/, '');
    expect(last().fields?.[0]?.when).toEqual({ require: yes, enable: yes });
  });

  it('keeps a member that the host changed beside the builder', async () => {
    const { last, rerender } = open();
    await rerender({ schema: { ...full, description: 'For the autumn event.' } });
    await type('Form title', 'Autumn');
    expect(last()).toMatchObject({ title: 'Autumn', description: 'For the autumn event.' });
  });

  it('gives back a form without steps, with every field and the rest', async () => {
    const { fields, ...rest } = full;
    const { last } = open({ ...rest, steps: [{ id: 'one', title: 'One', fields: fields ?? [] }] });
    await type('Form title', 'Flat');
    expect(last()).toEqual({ ...full, title: 'Flat' });
  });
});
