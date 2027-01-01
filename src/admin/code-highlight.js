import { createHighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import codeTheme from '../lib/code-theme.mjs';

const grammars = {
  python: () => import('shiki/langs/python.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  bash: () => import('shiki/langs/bash.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  java: () => import('shiki/langs/java.mjs'),
};
const highlighter = createHighlighterCore({
  themes: [codeTheme],
  langs: [],
  engine: createJavaScriptRegexEngine(),
});
const loaded = new Map();

export async function codeTokens(source, lang) {
  if (!Object.hasOwn(grammars, lang)) return undefined;
  if (!loaded.has(lang)) loaded.set(lang, highlighter.then((instance) => instance.loadLanguage(grammars[lang]())));
  await loaded.get(lang);
  const instance = await highlighter;
  return instance.codeToTokens(source, { lang, theme: codeTheme.name }).tokens;
}
