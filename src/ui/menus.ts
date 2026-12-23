import { $ } from '../page.ts';

const menu = $('opts');
const list = (open: boolean) => {
  menu.hidden = !open;
  $('more').setAttribute('aria-expanded', String(open));
};

// open one panel and close the other, or with no name close everything
export const show = (id?: string) => {
  for (const p of ['layers', 'colors']) {
    $(p).hidden = p !== id || !$(p).hidden;
    $(p + '-b').setAttribute('aria-expanded', String(!$(p).hidden));
  }
  if (!id) list(false);
};
$('layers-b').onclick = () => show('layers');
$('colors-b').onclick = () => show('colors');
$('more').onclick = () => {
  const open = !!menu.hidden;
  show();
  list(open);
};
