const openers = {
  python: /[:([{]$/,
  bash: /(?:\b(?:then|do|else)|[({])$/,
  default: /[([{]$/,
};
const unit = '    ';

// Pasted code can hold its lines as elements, so text offsets are mapped to nodes here.
function read(block) {
  const starts = new Map();
  const ends = new Map();
  const texts = [];
  let text = '';
  let broken = false;
  function visit(node) {
    const element = node !== block && ['DIV', 'P'].includes(node.nodeName);
    if (broken || (element && starts.size > 1)) text += '\n';
    broken = false;
    starts.set(node, text.length);
    if (node.nodeType === Node.TEXT_NODE) {
      texts.push(node);
      text += node.data;
    } else if (node.nodeName === 'BR' && (node.nextSibling || node.parentNode === block)) text += '\n';
    for (const child of node.childNodes) visit(child);
    ends.set(node, text.length);
    if (element) broken = Boolean(node.nextSibling) && !['DIV', 'P'].includes(node.nextSibling.nodeName);
  }
  visit(block);
  return {
    text,
    offset: (node, offset) => node.nodeType === Node.TEXT_NODE ? starts.get(node) + offset
      : node.childNodes[offset] ? starts.get(node.childNodes[offset]) : ends.get(node),
    point(offset) {
      const node = texts.find((item) => starts.get(item) <= offset && offset <= ends.get(item));
      if (node) return [node, offset - starts.get(node)];
      const line = [...starts].reverse().find(([item, start]) => start === offset && item.nodeType === Node.ELEMENT_NODE && item.nodeName !== 'BR');
      return [line?.[0] ?? block, 0];
    },
  };
}

export const codeText = (block) => read(block).text;

function selectionIn(block) {
  const code = read(block);
  const range = window.getSelection().getRangeAt(0);
  return { code, start: code.offset(range.startContainer, range.startOffset), end: code.offset(range.endContainer, range.endOffset) };
}

function select(block, start, end = start) {
  const code = read(block);
  window.getSelection().setBaseAndExtent(...code.point(start), ...code.point(end));
}

// execCommand keeps the browser's own undo history for typed code.
const insert = (text) => document.execCommand('insertText', false, text);

export function breakLine(block, language) {
  const { code, start } = selectionIn(block);
  const line = code.text.slice(code.text.lastIndexOf('\n', start - 1) + 1, start);
  const indent = /^[ \t]*/.exec(line)[0];
  const comment = ['python', 'bash'].includes(language) ? /(^|\s)#.*$/ : /\/\/.*$/;
  const deeper = language && (openers[language] ?? openers.default).test(line.replace(comment, '').trimEnd());
  document.execCommand('insertLineBreak');
  const space = indent + (deeper ? (indent.includes('\t') ? '\t' : unit) : '');
  if (space) insert(space);
}

export function shiftLines(block, outdent) {
  const { code: { text }, start, end } = selectionIn(block);
  if (!outdent && start === end) { insert(unit); return; }
  const last = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const lines = [];
  for (let from = start ? text.lastIndexOf('\n', start - 1) + 1 : 0; from <= last;) {
    const stop = text.indexOf('\n', from);
    lines.push({ from, line: text.slice(from, stop < 0 ? text.length : stop) });
    if (stop < 0) break;
    from = stop + 1;
  }
  let first = start;
  let total = 0;
  for (const { from, line } of lines.reverse()) {
    const removed = outdent ? /^(?:\t| {1,4})?/.exec(line)[0].length : 0;
    const added = outdent || !line ? 0 : unit.length;
    if (!removed && !added) continue;
    select(block, from, from + removed);
    if (removed) document.execCommand('delete');
    else insert(unit);
    total += added - removed;
    if (from <= start) first = Math.max(from, start + added - removed);
  }
  select(block, first, start === end ? first : Math.max(first, end + total));
}
