import githubLight from 'shiki/themes/github-light.mjs';

const ink = '#232c3a';
const blue = '#184e99';
const plum = '#853d63';
const brown = '#8a4427';
const green = '#256851';
const muted = '#596474';

const replacements = {
  '#24292e': ink, '#6a737d': muted, '#005cc5': blue, '#6f42c1': blue,
  '#d73a49': plum, '#032f62': green, '#22863a': green, '#e36209': brown,
};

// Shared by published notes and the editor, so code looks the same in both.
export default {
  ...githubLight,
  name: 'note-code',
  colors: { ...githubLight.colors, 'editor.background': '#f1f3f5', 'editor.foreground': ink },
  tokenColors: [
    ...githubLight.tokenColors.map((rule) => ({
      ...rule, settings: { ...rule.settings, foreground: replacements[rule.settings.foreground] ?? rule.settings.foreground },
    })),
    { scope: ['constant.numeric', 'constant.language', 'storage.type.number'], settings: { foreground: brown } },
  ],
};
