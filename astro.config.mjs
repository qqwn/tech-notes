import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import noteMarkdown from './src/lib/note-markdown.mjs';
import codeTheme from './src/lib/code-theme.mjs';

export default defineConfig({
  site: 'https://qqwn.github.io',
  base: '/tech-notes',
  trailingSlash: 'always',
  markdown: { processor: satteri({ hastPlugins: [noteMarkdown] }), shikiConfig: { theme: codeTheme } },
  devToolbar: { enabled: false },
});
