// ---------- every word the player reads is in text.json. A sentence there has slots, like {place}, that are filled in here
import TEXT from '../text.json' with { type: 'json' };
export { TEXT };

// a slot nobody fills stays as it is, so a misspelt one is easy to see
export const fill = (sentence: string, slots: Record<string, string | number>) =>
  sentence.replace(/{(\w+)}/g, (slot, name) => String(slots[name] ?? slot));

// text going into HTML
export const safe = (x: string) => x.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
