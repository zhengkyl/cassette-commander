// ---------- names for whatever a dot stands for
const title = (list) => {
  const fl = [...new Set(list.map((s) => s.fleet))];
  if (fl.length > 2) return fl.length + ' fleets';
  if (fl.length === 2) return fl.map((f) => FLEETS[f].name.replace(' Fleet', '')).join(' and ') + (list[0].side === 'us' ? ' Fleets' : '');
  const all = G.ships.filter((s) => s.fleet === fl[0] && alive(s));
  if (all.length === list.length && list.length) return FLEETS[fl[0]].name;
  if (list.length === 1) return list[0].name;
  const sq = [...new Set(list.map((s) => s.squad))];
  if (sq.length === 1 && G.ships.filter((s) => s.squad === sq[0] && alive(s)).length === list.length) return SQUADS[sq[0]] + ' Squadron';
  return FLEETS[fl[0]].name + ', ' + list.length + ' ships';
};
const chosen = () => G.sel.map((i) => G.ships[i]).filter(alive);
