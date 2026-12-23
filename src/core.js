'use strict';
const $ = (i) => document.getElementById(i),
  TAU = Math.PI * 2,
  still = matchMedia('(prefers-reduced-motion:reduce)');
// every color on the page, by what it is for. The panel at the bottom right changes them
const ROLES = [
  ['axes', 'Axes', '#FF5A00'],
  ['sky', 'Background stars', '#FF5A00'],
  ['stars', 'Stars', '#FFFFFF'],
  ['planets', 'Planets', '#FF5A00'],
  ['orbits', 'Orbits', '#FF5A00'],
  ['mesh', 'Gravity mesh', '#2443FF'],
  ['us', 'Your ships', '#00F5A0'],
  ['them', 'Enemy ships', '#FF1230'],
  ['orders', 'Orders', '#FFD92E'],
  ['names', 'Names and marks', '#FFFFFF'],
  ['guides', 'Guide lines', '#FFFFFF'],
  ['ui', 'Controls', '#FF5A00'],
  ['bg', 'Background', '#000000'],
];
const SWATCH = [
  ['Orange', '#FF5A00'],
  ['Yellow', '#FFD92E'],
  ['Red', '#FF1230'],
  ['Teal', '#00F5A0'],
  ['Pale blue', '#8CD2FF'],
  ['Blue', '#2443FF'],
  ['Dark blue', '#1C38E8'],
  ['White', '#FFFFFF'],
  ['Black', '#000000'],
];
const C = Object.fromEntries(ROLES.map(([k, , c]) => [k, c]));
