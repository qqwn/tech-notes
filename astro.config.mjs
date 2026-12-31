import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import noteMarkdown from './src/lib/note-markdown.mjs';

export default defineConfig({
  site: 'https://qqwn.github.io',
  base: '/tech-notes',
  trailingSlash: 'always',
  markdown: { processor: satteri({ hastPlugins: [noteMarkdown] }) },
  devToolbar: { enabled: false },
});
