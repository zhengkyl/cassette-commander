// ---------- small helpers for the page around the canvas

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const still = matchMedia('(prefers-reduced-motion:reduce)');
export const put = (el: Element, x: string) => {
  if (el.textContent !== x) el.textContent = x;
};

export const store = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
};

export const stored = (key: string): Record<string, unknown> => {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch (e) {
    return {};
  }
};
