import { hydrate } from 'svelte';
import PlainForms from './PlainForms.svelte';

/* tests/e2e/form-no-script.spec.ts: takes over the HTML that a server printed. */
const target = document.getElementById('app');
if (!target) throw new Error('missing #app');
hydrate(PlainForms, { target });
document.documentElement.dataset.ready = '';
