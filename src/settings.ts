// every color on the page, by what it is for. The panel at the bottom right changes them
export const ROLES = {
  axes: '#FF5A00',
  sky: '#FF5A00',
  stars: '#FFFFFF',
  planets: '#FF5A00',
  orbits: '#FF5A00',
  mesh: '#2443FF', // the grid at the level of a star
  patch: '#00B39B', // and the one at what you look at
  gates: '#FFFFFF',
  us: '#6EC8FF',
  them: '#E758C0',
  orders: '#FFD92E',
  names: '#FFFFFF',
  guides: '#FFFFFF',
  ui: '#FF5A00',
  bg: '#000000',
};

export type Role = keyof typeof ROLES;
export const SWATCHES = {
  orange: '#FF5A00',
  yellow: '#FFD92E',
  red: '#FF1230',
  pink: '#E758C0',
  teal: '#00B39B',
  paleBlue: '#6EC8FF',
  blue: '#2443FF',
  darkBlue: '#1C38E8',
  white: '#FFFFFF',
  black: '#000000',
};
export const C = { ...ROLES };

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
  links: true,
  rings: true,
  courses: true,
  guides: true,
};

export type Layer = Exclude<keyof typeof LAY, 'strength'>;
