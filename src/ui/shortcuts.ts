// ---------- the list of everything the mouse and the keys do. Whatever is added in keys.ts or pointer.ts goes in text.json too
import { $ } from '../page.ts';
import { safe, TEXT } from '../text.ts';

$('keys').innerHTML = TEXT.shortcuts.lists
  .map((list) => `<dl>${Object.entries(list).map(([key, does]) => `<dt>${safe(key)}</dt><dd>${safe(does)}</dd>`).join('')}</dl>`)
  .join('');
