import { $ } from '../page.ts';

const PANELS = ['layers', 'colors', 'keys'];
// open one panel and close the others, or with no name close them all
export const show = (id?: string) => {
  for (const p of PANELS) {
    $(p).hidden = p !== id || !$(p).hidden;
    $(p + '-b').setAttribute('aria-expanded', String(!$(p).hidden));
  }
};
// whether there was one to close
export const closed = () => {
  const open = PANELS.some((p) => !$(p).hidden);
  show();
  return open;
};
for (const p of PANELS) $(p + '-b').onclick = () => show(p);
