<script lang="ts">
import { Composer } from '@texuli/chat';
import { SchemaForm } from '@texuli/forms';
import { createFormController, validateFormSchema } from '@texuli/forms/model';
import { Button } from 'texuli/button';
import { Field, Form } from 'texuli/field';
import { Input } from 'texuli/input';

/* tests/e2e/form-no-script.spec.ts: the same page with and without its script. */
let sent = $state<string[]>([]);
let release = $state<(() => void) | null>(null);

const checked = validateFormSchema({
  title: 'Trip',
  fields: [
    { name: 'city', type: 'text', label: 'City' },
    { name: 'days', type: 'number', label: 'Days' },
  ],
});
if (!checked.ok) throw new Error('the fixture form is not valid');
const trip = checked.form;
const controller = createFormController(trip, {
  onSubmit: () => {
    sent.push('trip');
    return { ok: true };
  },
});
</script>

<section data-form="sign-in">
  <Form
    onValidate={(values) => (values.email ? null : { email: 'Write your email.' })}
    onSubmitValues={(values) =>
      new Promise<void>((resolve) => {
        sent.push(`sign-in ${values.email}`);
        release = resolve;
      })}
  >
    <Field label="Email">
      {#snippet children(control)}<Input name="email" {...control.props} />{/snippet}
    </Field>
    <Field label="Password">
      {#snippet children(control)}<Input type="password" name="password" {...control.props} />{/snippet}
    </Field>
    <Button type="submit">Sign in</Button>
  </Form>
  <button type="button" onclick={() => release?.()}>Answer</button>
</section>

<section data-form="search">
  <Form action="/__search" method="get">
    <Field label="Words">
      {#snippet children(control)}<Input name="q" {...control.props} />{/snippet}
    </Field>
    <Button type="submit">Search</Button>
  </Form>
</section>

<section data-form="trip"><SchemaForm form={trip} {controller} /></section>

<section data-form="chat"><Composer onSubmit={(message) => sent.push(`chat ${message}`)} /></section>

<dialog open data-form="dialog" style="position: static">
  <Form onSubmitValues={(values) => void sent.push(`dialog ${values.nick}`)}>
    <Field label="Nickname">
      {#snippet children(control)}<Input name="nick" {...control.props} />{/snippet}
    </Field>
    <Button type="submit">Keep</Button>
  </Form>
</dialog>

<output data-sent>{sent.join(', ')}</output>
