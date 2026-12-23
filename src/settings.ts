// every color on the page, by what it is for. The panel at the bottom right changes them. Labels are in text.json
export const ROLES = [
  ['axes', '#FF5A00'],
  ['sky', '#FF5A00'],
  ['stars', '#FFFFFF'],
  ['planets', '#FF5A00'],
  ['orbits', '#FF5A00'],
  ['mesh', '#2443FF'],
  ['gates', '#8CD2FF'],
  ['us', '#00F5A0'],
  ['them', '#FF1230'],
  ['orders', '#FFD92E'],
  ['names', '#FFFFFF'],
  ['guides', '#FFFFFF'],
  ['ui', '#FF5A00'],
  ['bg', '#000000'],
] as const;

export type Role = (typeof ROLES)[number][0];
export const SWATCH = [
  ['orange', '#FF5A00'],
  ['yellow', '#FFD92E'],
  ['red', '#FF1230'],
  ['teal', '#00F5A0'],
  ['paleBlue', '#8CD2FF'],
  ['blue', '#2443FF'],
  ['darkBlue', '#1C38E8'],
  ['white', '#FFFFFF'],
  ['black', '#000000'],
] as const;
export const C = Object.fromEntries(ROLES) as Record<Role, string>;

// MOCK: how much of the network shows while you look at the galaxy from the side
export const NETS = ['front', 'dots', 'stars', 'lines'] as const;
export const MOCK = { net: 'front' as (typeof NETS)[number] };

// what is drawn, and how strongly influence is
export const LAY = {
  strength: 35,
  infl: true,
  axes: true,
  sky: true,
  names: true,
  horizon: true,
  mesh: true,
  orbits: true,
  rings: true,
  courses: true,
  guides: true,
};

export type Layer = Exclude<keyof typeof LAY, 'strength'>;
