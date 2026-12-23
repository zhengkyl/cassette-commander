import { defineConfig } from 'vite';
import { safe, TEXT } from './src/text.ts';

// index.html takes its words from text.json: {{end.again}} is `again` under `end`
const words = {
  name: 'words',
  transformIndexHtml: {
    order: 'pre' as const,
    handler: (html: string) =>
      html.replace(/{{([\w.]+)}}/g, (_, path: string) => {
        const text = path.split('.').reduce<any>((at, key) => at?.[key], TEXT);
        if (typeof text !== 'string') throw new Error(`text.json has no ${path}`);
        return safe(text);
      }),
  },
};

// relative paths, so the build runs from any folder: GitHub Pages serves it under /cassette-commander/
export default defineConfig({ base: './', plugins: [words] });
