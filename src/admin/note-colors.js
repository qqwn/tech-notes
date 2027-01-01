export const palettes = {
  ink: [['default', '기본'], ['blue', '파랑'], ['red', '빨강'], ['green', '초록'], ['purple', '보라']],
  bg: [['default', '없음'], ['blue', '파랑'], ['red', '빨강'], ['green', '초록'], ['yellow', '노랑']],
};

const valid = new Set([
  'note-color-block',
  ...Object.entries(palettes).flatMap(([type, entries]) => entries
    .map(([key]) => key).map((key) => `note-${type}-${key}`)),
]);

export function noteColorClasses(node) {
  return [...node.classList].filter((name) => valid.has(name));
}

export function installNoteColors(markdown) {
  markdown.inline.ruler.before('html_inline', 'note_colors', (state, silent) => {
    const token = /^(<span class="([a-z -]+)">|<\/span>)/.exec(state.src.slice(state.pos, state.posMax));
    if (!token) return false;
    const classes = token[2]?.split(' ');
    if (classes) {
      if (classes.some((name) => !valid.has(name)) || !state.src.slice(state.pos + token[0].length, state.posMax).includes('</span>')) return false;
    } else if (!state.noteColorDepth) return false;
    if (!silent) {
      state.noteColorDepth = (state.noteColorDepth || 0) + (classes ? 1 : -1);
      const tag = state.push(classes ? 'span_open' : 'span_close', 'span', classes ? 1 : -1);
      if (classes) tag.attrSet('class', classes.join(' '));
    }
    state.pos += token[0].length;
    return true;
  });
}
