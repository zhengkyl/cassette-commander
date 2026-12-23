// ---------- keys
const KEYS = {
  ' ': () => speed(G.sp ? 0 : G.keep),
  Tab: nextFleet,
  f: flyChosen,
  Backspace: back,
  h: nextLevel,
  q: () => roll(-0.12),
  e: () => roll(0.12),
  ArrowLeft: () => turn(-13, 0),
  ArrowRight: () => turn(13, 0),
  ArrowUp: () => turn(0, 13),
  ArrowDown: () => turn(0, -13),
  '-': () => zoom(1.3),
  '=': () => zoom(1 / 1.3),
  '+': () => zoom(1 / 1.3),
};
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'Escape') {
    drag = null;
    show();
    look(null);
  } else if (/^[1-5]$/.test(k)) speed(+k);
  else if (k === 'l') show('layers');
  else if (k === 'c') show('colors');
  // the rest belong to the map, so that buttons and Shift+Tab still work as they do everywhere
  else if (KEYS[k] && !(k === 'Tab' && e.shiftKey) && (e.target === cv || e.target === document.body)) {
    e.preventDefault();
    KEYS[k]();
  }
});
// after a mouse click on a button the keys go back to the map
addEventListener('click', (e) => {
  if (e.detail && e.target.closest('button') && !e.target.closest('#layers, #colors')) cv.focus();
});
addEventListener('resize', size);
document.fonts?.ready.then(() => {
  widths.clear();
  dirty = true;
});
