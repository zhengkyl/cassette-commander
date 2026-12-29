import { $ } from '../page.ts';

// open one panel and close the other, or with no name close both
export const show = (id?: string) => {
  for (const p of ['layers', 'colors']) {
    $(p).hidden = p !== id || !$(p).hidden;
    $(p + '-b').setAttribute('aria-expanded', String(!$(p).hidden));
  }
};
$('layers-b').onclick = () => show('layers');
$('colors-b').onclick = () => show('colors');
