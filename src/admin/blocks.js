import { markdown, prepareImage, publicPath } from './presentation.js';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { noteColorClasses, palettes } from './note-colors.js';
import { createWidePicker } from './wide-picker.js';
import { breakLine, codeText, shiftLines } from './code-indent.js';
import { caretAtEdge, placeCaret } from './block-caret.js';
import { startBlockSelection } from './block-selection.js';

const types = {
  paragraph: ['본문', 'text'],
  h1: ['제목 1', 'h1', 'heading1'],
  h2: ['제목 2', 'h2', 'heading2'],
  h3: ['제목 3', 'h3', 'heading3'],
  bullet: ['글머리 목록', 'bullet', 'list', '목록'],
  ordered: ['번호 목록', 'numbered', 'ordered'],
  quote: ['인용', 'quote'],
  divider: ['구분선', 'divider', 'hr'],
  callout: ['강조 박스', 'callout', '강조', '콜아웃'],
  code: ['코드 블록', 'code', '코드'],
  rendered: ['본문 블록'],
  raw: ['Markdown 블록'],
};
const converter = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
converter.use(gfm);
converter.addRule('noteHighlight', { filter: 'mark', replacement: (text) => '==' + text + '==' });
converter.addRule('noteColors', {
  filter: (node) => node.nodeName === 'SPAN' && noteColorClasses(node).some((name) => name !== 'note-color-block'),
  replacement: (text, node) => colorSpan(text, node),
});
const shortcuts = { '#': 'h1', '##': 'h2', '###': 'h3', '-': 'bullet', '1.': 'ordered', '>': 'quote' };
const tick = String.fromCharCode(96);
const languages = [
  ['python', 'Python'], ['javascript', 'JavaScript'], ['bash', 'Bash'], ['sql', 'SQL'],
  ['c', 'C'], ['cpp', 'C++'], ['java', 'Java'], ['', 'Plain text'],
].map(([key, label]) => ({ key, label }));
const aliases = { py: 'python', js: 'javascript', sh: 'bash', shell: 'bash', 'c++': 'cpp', text: '' };

function codeLanguage(block) {
  const value = block.dataset.language?.trim().split(/\s+/)[0] || '';
  return Object.hasOwn(aliases, value) ? aliases[value] : value;
}

function colorSpan(text, node) {
  const classes = noteColorClasses(node);
  return classes.some((name) => name !== 'note-color-block') ? '<span class="' + classes.join(' ') + '">' + text + '</span>' : text;
}

function codeSpan(value) {
  const fence = tick.repeat(1 + Math.max(0, ...(value.match(/`+/g) || []).map((run) => run.length)));
  const padding = /^[` ]|[` ]$/.test(value) && value.trim() ? ' ' : '';
  return fence + padding + value + padding + fence;
}

function inline(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent.replace(/[\\`*_~[\]<>#=|]/g, '\\$&');
  if (node.nodeName === 'BR') return '\n';
  if (node.nodeName === 'CODE') return codeSpan(node.textContent);
  const children = [...node.childNodes].map(inline).join('');
  const delimiter = { B: '**', STRONG: '**', I: '*', EM: '*', STRIKE: '~~', S: '~~', DEL: '~~', MARK: '==' }[node.nodeName];
  if (delimiter && children.trim()) return children.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, before, content, after) =>
    before + delimiter + content + delimiter + after);
  if (node.nodeName === 'IMG') return '![' + node.alt.replace(/[\\[\]]/g, '\\$&') + '](' + destination(node, 'src') + ')';
  if (node.nodeName === 'A') return '[' + children + '](' + destination(node, 'href') + ')';
  if (node.nodeName === 'SPAN') return colorSpan(children, node);
  if (node.nodeName === 'DIV' || node.nodeName === 'P') return '\n' + children;
  return children;
}

function destination(node, attribute) {
  const url = node.getAttribute(attribute)?.replace(/[<>\s]/g, encodeURIComponent) || '';
  const title = node.getAttribute('title');
  return '<' + url + '>' + (title ? ' "' + title.replace(/["\\]/g, '\\$&') + '"' : '');
}

function typeBlock(block, type) {
  block.dataset.block = type;
  block.contentEditable = ['code', 'raw', 'divider'].includes(type) ? 'plaintext-only' : 'true';
  block.setAttribute('aria-label', types[type][0]);
}

function newBlock(type = 'paragraph', value = '') {
  const block = document.createElement('div');
  block.className = 'writing-block';
  block.setAttribute('role', 'textbox');
  block.setAttribute('aria-multiline', 'true');
  block.textContent = value;
  typeBlock(block, type);
  return block;
}

function loadBlock(type, source, env) {
  const block = newBlock(type);
  if (type === 'raw') block.textContent = source;
  else if (type === 'rendered') block.innerHTML = markdown.render(source, env);
  else if (type === 'code') {
    const fence = markdown.parse(source, env)[0];
    block.textContent = fence.content.replace(/\n$/, '');
    block.dataset.language = fence.info || '';
  } else if (type !== 'divider') {
    block.innerHTML = markdown.renderInline(source, env);
  }
  return block;
}

function readBlocks(source) {
  const env = {};
  const lines = source.split('\n');
  const tokens = markdown.parse(source, env);
  const blocks = [];
  let end = 0;
  for (const [index, token] of tokens.entries()) {
    if (token.level || !token.map || token.map[0] < end) continue;
    const [start, next] = token.map;
    const gap = lines.slice(end, start).join('\n');
    if (gap.trim()) blocks.push([loadBlock('raw', gap, env), gap]);
    end = next;
    const original = lines.slice(start, next).join('\n');
    const single = !original.includes('\n');
    const callout = /^> \[!NOTE\]\n> ([^\n]+)$/i.exec(original);
    let block;
    if (token.type === 'heading_open' && ['h1', 'h2', 'h3'].includes(token.tag)) {
      block = loadBlock(token.tag, tokens[index + 1].content, env);
    } else if (token.type === 'paragraph_open') block = loadBlock('paragraph', tokens[index + 1].content, env);
    else if (token.type === 'fence' || token.type === 'code_block') block = loadBlock('code', original, env);
    else if (token.type === 'hr') block = loadBlock('divider', '', env);
    else if (callout) block = loadBlock('callout', callout[1], env);
    else if (token.type === 'blockquote_open' && single) block = loadBlock('quote', original.replace(/^> ?/, ''), env);
    else if (token.type === 'bullet_list_open' && single) block = loadBlock('bullet', original.replace(/^\s*[-*+]\s+/, ''), env);
    else if (token.type === 'ordered_list_open' && single) block = loadBlock('ordered', original.replace(/^\s*\d+[.)]\s+/, ''), env);
    else block = loadBlock('rendered', original, env);
    blocks.push([block, original]);
  }
  const tail = lines.slice(end).join('\n');
  if (tail.trim()) blocks.push([loadBlock('raw', tail, env), tail]);
  return blocks;
}

function writeBlock(block) {
  const type = block.dataset.block;
  if (type === 'divider') return '---';
  if (type === 'raw') return block.innerText;
  if (type === 'rendered') return converter.turndown(block);
  if (type === 'code') {
    const content = codeText(block);
    const fence = tick.repeat(1 + Math.max(2, ...(content.match(/`+/g) || []).map((run) => run.length)));
    return fence + (block.dataset.language || '') + '\n' + content + '\n' + fence;
  }
  const content = [...block.childNodes].map(inline).join('').trim();
  if (!content) return '';
  if (/^h[1-3]$/.test(type)) return '#'.repeat(Number(type[1])) + ' ' + content.replaceAll('\n', ' ');
  if (type === 'bullet') return '- ' + content.replaceAll('\n', '\n  ');
  if (type === 'ordered') return '1. ' + content.replaceAll('\n', '\n   ');
  if (type === 'quote' || type === 'callout') {
    return (type === 'callout' ? '> [!NOTE]\n' : '') + '> ' + content.replaceAll('\n', '\n> ');
  }
  return content.replace(/^(\s*)([-+>]|\d+[.)])(?= )/gm, '$1\\$2');
}

export function startBlocks(root, initialBody, {
  title = root.querySelector('[data-field="title"]'), onOutline, onImageError, images = [],
} = {}) {
  const area = root.querySelector('[data-blocks]');
  const commands = root.querySelector('[data-commands]');
  const blockEditor = commands.parentElement;
  const outline = root.querySelector('[data-outline]');
  const menu = root.querySelector('[data-block-menu]');
  const originals = new WeakMap();
  const uploads = new Map();
  let source = initialBody;
  let baseline = '';
  let active;
  let selection;
  let menuBlock;
  let commandIndex = 0;
  let commandBlock;
  let caretColumn;

  function focus(block) {
    block.focus();
    window.getSelection().collapse(block, block.childNodes.length);
  }

  const blocks = () => [...area.querySelectorAll(':scope > .editor-row > .block-content > [data-block]')];
  const row = (block) => block.closest('.editor-row');
  const blockIn = (entry) => entry?.querySelector('[data-block]');
  const lastBlock = () => blockIn(area.lastElementChild);

  function refreshCode(block) {
    const preview = row(block).querySelector('.code-preview');
    const source = codeText(block);
    const lang = codeLanguage(block);
    preview.textContent = source + '\u200b';
    if (!languages.some(({ key }) => key && key === lang)) return;
    void import('./code-highlight.js').then(({ codeTokens }) => codeTokens(source, lang)).then((lines) => {
      if (!lines || !preview.isConnected || codeText(block) !== source || codeLanguage(block) !== lang) return;
      const fragment = document.createDocumentFragment();
      lines.forEach((line, index) => {
        if (index) fragment.append('\n');
        for (const token of line) {
          const span = document.createElement('span');
          span.style.color = token.color || '';
          span.textContent = token.content;
          fragment.append(span);
        }
      });
      fragment.append('\u200b');
      preview.replaceChildren(fragment);
    }).catch(() => { /* Plain code stays visible if highlighting cannot load. */ });
  }

  function configureRow(block) {
    const entry = row(block);
    entry.querySelector('.code-header')?.remove();
    entry.querySelector('.code-preview')?.remove();
    entry.querySelector('.code-exit')?.remove();
    const handle = entry.querySelector('.block-handle');
    handle.setAttribute('aria-label', types[block.dataset.block][0] + ' 블록 메뉴');
    entry.classList.toggle('editor-row--code', block.dataset.block === 'code');
    if (block.dataset.block !== 'code') return;

    const header = document.createElement('div');
    header.className = 'code-header';
    const title = document.createElement('span');
    title.textContent = '코드 블록';
    const choice = document.createElement('div');
    header.append(title, choice);
    const value = codeLanguage(block);
    const options = languages.some(({ key }) => key === value) ? languages : [...languages, { key: value, label: value }];
    createWidePicker(choice, {
      label: '언어', options, value,
      onChange(next) { block.dataset.language = next; refreshCode(block); },
    });
    entry.insertBefore(header, block.parentElement);
    const preview = document.createElement('pre');
    preview.className = 'code-preview';
    preview.setAttribute('aria-hidden', 'true');
    block.before(preview);
    const hint = document.createElement('div');
    hint.className = 'code-exit';
    const keys = document.createElement('kbd');
    keys.textContent = 'Shift + Enter';
    hint.append(keys, '다음 본문');
    entry.append(hint);
  }

  function wrap(block) {
    const entry = document.createElement('div');
    entry.className = 'editor-row';
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'block-handle';
    handle.textContent = '⠿';
    handle.setAttribute('aria-controls', menu.id);
    handle.setAttribute('aria-expanded', 'false');
    const content = document.createElement('div');
    content.className = 'block-content';
    content.append(block);
    entry.append(handle, content);
    configureRow(block);
    return entry;
  }

  function addAfter(block, next = newBlock()) {
    row(block).after(wrap(next));
    focus(next);
    updateOutline();
    return next;
  }

  const blockSignature = (block) => [block.dataset.block, block.dataset.language || '', block.innerHTML].join(':');
  function signature() {
    return blocks().map(blockSignature).join('\u0000');
  }

  function blockSource(block) {
    const original = originals.get(block);
    return original?.signature === blockSignature(block) ? original.source : writeBlock(block);
  }

  function serialize() {
    if (signature() === baseline) return source;
    return blocks().map(blockSource).filter((part) => part.trim()).join('\n\n');
  }

  function updateOutline() {
    const headings = blocks().flatMap((block) => {
      if (/^h[1-3]$/.test(block.dataset.block) && block.textContent.trim()) {
        return [{ level: Number(block.dataset.block[1]), title: block.textContent, block }];
      }
      return [];
    });
    outline.replaceChildren(...headings.map(({ level, title, block }) => {
      const item = document.createElement('li');
      item.style.paddingInlineStart = (level - 1) * .65 + 'rem';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.onclick = () => {
        block.scrollIntoView({ block: 'center' });
        focus(block);
      };
      item.append(button);
      return item;
    }));
    onOutline?.(headings.length);
  }

  function createRows(text) {
    return readBlocks(text).map(([block, original]) => {
      for (const image of block.querySelectorAll('img[src]')) {
        const upload = uploads.get(image.getAttribute('src'));
        if (upload) image.srcset = upload.previewUrl;
      }
      originals.set(block, { signature: blockSignature(block), source: original });
      const entry = wrap(block);
      if (block.dataset.block === 'code') refreshCode(block);
      return entry;
    });
  }

  function reload() {
    showMenu();
    area.replaceChildren(...createRows(source));
    area.append(wrap(newBlock()));
    baseline = signature();
    active = blockIn(area.firstElementChild);
    closeCommands();
    updateOutline();
  }

  function addUpload(upload) {
    const src = publicPath(upload.path);
    uploads.set(src, { ...upload, previewUrl: URL.createObjectURL(upload.file) });
    return src;
  }

  function clearUploads() {
    for (const { previewUrl } of uploads.values()) URL.revokeObjectURL(previewUrl);
    uploads.clear();
  }

  function insertImages(files) {
    try {
      const prepared = [...files].map(prepareImage);
      if (!prepared.length) return;
      let block = active?.isConnected ? active : lastBlock();
      for (const upload of prepared) {
        if (block.dataset.block !== 'paragraph' || block.textContent.trim() || block.querySelector('img')) {
          const next = newBlock();
          row(block).after(wrap(next));
          block = next;
        }
        const image = document.createElement('img');
        const src = addUpload(upload);
        image.srcset = uploads.get(src).previewUrl;
        image.src = src;
        image.alt = upload.file.name.replace(/\.[^.]+$/, '').replace(/\s+/g, ' ').trim() || '사진';
        block.replaceChildren(image);
      }
      const next = blockIn(row(block).nextElementSibling);
      if (next) focus(next);
      else addAfter(block);
      closeCommands();
    } catch (error) {
      onImageError?.(error.message);
    }
  }

  function closeCommands() {
    commands.hidden = true;
    commandBlock = undefined;
  }

  function positionCommands() {
    if (!commandBlock?.isConnected) return;
    const top = commandBlock.getBoundingClientRect().bottom - blockEditor.getBoundingClientRect().top;
    commands.style.setProperty('--menu-top', top + 'px');
  }

  new ResizeObserver(positionCommands).observe(area);

  function changeType(type, clear = false) {
    closeCommands();
    const block = active?.isConnected ? active : lastBlock();
    showMenu();
    if (clear || type === 'divider') block.replaceChildren();
    if (type === 'code' || type === 'raw') block.textContent = block.innerText;
    else if (block.dataset.block === 'code') block.textContent = block.innerText;
    typeBlock(block, type);
    configureRow(block);
    if (type === 'code') refreshCode(block);
    if (type === 'divider') {
      const next = blockIn(row(block).nextElementSibling);
      if (next) focus(next);
      else addAfter(block);
    } else focus(block);
    closeCommands();
    updateOutline();
  }

  function markCommand() {
    for (const [index, button] of [...commands.children].entries()) {
      button.classList.toggle('selected-command', index === commandIndex);
    }
  }

  function updateCommands(block) {
    const match = block.dataset.block === 'paragraph' && /^\/([^\n]*)$/.exec(block.textContent);
    if (!match) return closeCommands();
    const term = match[1].trim().toLowerCase();
    const matches = Object.entries(types).filter(([type, names]) =>
      !['raw', 'rendered'].includes(type) && names.some((name) => name.toLowerCase().includes(term)));
    if (!matches.length) return closeCommands();
    commands.replaceChildren(...matches.map(([type, names]) => {
      const button = document.createElement('button');
      button.type = 'button';
      const hint = document.createElement('kbd');
      hint.textContent = '/' + names[1];
      hint.setAttribute('aria-hidden', 'true');
      button.append(names[0], hint);
      button.onmousedown = (event) => event.preventDefault();
      button.onclick = () => changeType(type, true);
      return button;
    }));
    commandIndex = 0;
    markCommand();
    commandBlock = block;
    positionCommands();
    commands.hidden = false;
  }

  const selecting = startBlockSelection({
    area, blockIn, focus, write: blockSource, createRow: () => wrap(newBlock()),
    onStart() { showMenu(); closeCommands(); },
    onChange: updateOutline,
    onError: onImageError,
  });

  area.addEventListener('focusin', (event) => {
    const block = event.target.closest('[data-block]');
    if (block && block !== active) closeCommands();
    if (block) active = block;
  });
  area.addEventListener('beforeinput', (event) => {
    const block = event.target.closest('[data-block]');
    if (block?.dataset.block === 'divider' && event.inputType.startsWith('insert')) event.preventDefault();
  });
  area.addEventListener('input', (event) => {
    if (event.isComposing) return;
    const block = event.target.closest('[data-block]');
    if (block) updateInput(block);
  });
  area.addEventListener('compositionend', (event) => updateInput(event.target));

  function updateInput(block) {
    if (block.dataset.block === 'code') {
      refreshCode(block);
      return;
    }
    const shortcut = block.dataset.block === 'paragraph' && /^(#{1,3})[ \t]+([^\r\n]*)$|^(##)([^#\s][^\r\n]*)$/.exec(block.textContent);
    if (shortcut) {
      active = block;
      block.textContent = shortcut[2] ?? shortcut[4];
      changeType(shortcuts[shortcut[1] ?? shortcut[3]]);
    }
    if (block.contentEditable === 'true') inlineCode(block);
    updateCommands(block);
    updateOutline();
  }
  area.addEventListener('click', (event) => {
    if (event.target.closest('a')) event.preventDefault();
  });
  area.addEventListener('paste', (event) => {
    if (event.target.dataset.block === 'divider') { event.preventDefault(); return; }
    event.preventDefault();
    const images = [...event.clipboardData.files].filter((file) => file.type.startsWith('image/'));
    if (images.length) { insertImages(images); return; }
    const text = event.clipboardData.getData('text/plain');
    if (selecting.isCopied(text)) selecting.insert(createRows(text), event.target);
    else document.execCommand('insertText', false, text);
  });
  area.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    const block = event.target.closest('[data-block]');
    if (!block) return;
    const type = block.dataset.block;
    const range = window.getSelection();
    const vertical = ['ArrowUp', 'ArrowDown'].includes(event.key) && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey;
    if (!vertical) caretColumn = undefined;
    if (type === 'code' && event.shiftKey && event.key === 'Enter') {
      event.preventDefault();
      addAfter(block);
    } else if (type === 'code' && ['Enter', 'Tab'].includes(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (event.key === 'Enter') breakLine(block, codeLanguage(block));
      else shiftLines(block, event.shiftKey);
    } else if (!commands.hidden && ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) {
      event.preventDefault();
      if (event.key === 'Escape') closeCommands();
      else if (event.key === 'Enter') commands.children[commandIndex].click();
      else {
        commandIndex = (commandIndex + commands.children.length + (event.key === 'ArrowDown' ? 1 : -1)) % commands.children.length;
        markCommand();
        commands.children[commandIndex].scrollIntoView({ block: 'nearest' });
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      selecting.select(row(block));
    } else if (vertical) {
      const down = event.key === 'ArrowDown';
      const column = caretAtEdge(block, down);
      if (column === null) return;
      const next = blockIn(row(block)[down ? 'nextElementSibling' : 'previousElementSibling']);
      if (!next) return;
      event.preventDefault();
      caretColumn ??= column;
      placeCaret(next, caretColumn, down);
    } else if (event.key === ' ' && type === 'paragraph' && Object.hasOwn(shortcuts, block.textContent)
      && range.isCollapsed && range.focusOffset === block.textContent.length) {
      event.preventDefault();
      changeType(shortcuts[block.textContent], true);
    } else if (event.key === 'Enter' && !event.shiftKey && !['code', 'raw', 'rendered'].includes(type)) {
      event.preventDefault();
      const next = newBlock(['bullet', 'ordered'].includes(type) && block.textContent ? type : 'paragraph');
      if (range.rangeCount && block.contains(range.anchorNode) && block.contains(range.focusNode)) {
        range.deleteFromDocument();
        const rest = range.getRangeAt(0).cloneRange();
        rest.setEnd(block, block.childNodes.length);
        next.append(rest.extractContents());
      }
      addAfter(block, next);
    } else if (event.key === 'Backspace' && range.isCollapsed && (type === 'divider' || !block.textContent)) {
      event.preventDefault();
      const previous = blockIn(row(block).previousElementSibling);
      if (previous) { row(block).remove(); focus(previous); }
      else changeType('paragraph', true);
      updateOutline();
    }
  });

  function inlineCode(block) {
    const caret = window.getSelection();
    const node = caret.anchorNode;
    if (!caret.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !block.contains(node) || node.parentElement.closest('code')) return;
    const before = node.data.slice(0, caret.anchorOffset);
    const pair = /(?:^|[^\\`])`([^`\n]+)`$/.exec(before);
    if (!pair) return;
    const code = document.createElement('code');
    code.textContent = pair[1];
    const range = document.createRange();
    range.setStart(node, before.length - pair[1].length - 2);
    range.setEnd(node, before.length);
    range.deleteContents();
    range.insertNode(code);
    const after = document.createTextNode(' ');
    code.after(after);
    caret.collapse(after, 1);
  }

  function showMenu(block) {
    if (menuBlock) row(menuBlock)?.querySelector('.block-handle')?.setAttribute('aria-expanded', 'false');
    menuBlock = block;
    menu.hidden = !block;
    if (!block) return;
    const entry = row(block);
    entry.querySelector('.block-handle').setAttribute('aria-expanded', 'true');
    menu.style.setProperty('--menu-top', entry.getBoundingClientRect().top - blockEditor.getBoundingClientRect().top + 'px');
    for (const button of menu.querySelectorAll('[data-block-type]')) {
      button.setAttribute('aria-pressed', String(button.dataset.blockType === block.dataset.block));
    }
    for (const button of menu.querySelectorAll('[data-mark], [data-color]')) {
      button.disabled = block.contentEditable !== 'true';
    }
  }

  for (const [type, [label]] of Object.entries(types)) {
    if (['raw', 'rendered'].includes(type)) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.blockType = type;
    button.textContent = label;
    menu.querySelector('[data-block-types]').append(button);
  }

  function formatColor(block, type, color) {
    const range = selection?.commonAncestorContainer && block.contains(selection.commonAncestorContainer) ? selection : null;
    let span = range ? document.createElement('span') : block.firstElementChild;
    if (!range && !(block.childNodes.length === 1 && span?.classList.contains('note-color-block'))) {
      span = document.createElement('span');
      span.className = 'note-color-block';
      span.append(...block.childNodes);
      block.append(span);
    }
    span.classList.remove(...palettes[type].map(([key]) => 'note-' + type + '-' + key));
    if (color !== 'default' || range) span.classList.add('note-' + type + '-' + color);
    if (range) {
      span.append(range.extractContents());
      range.insertNode(span);
    }
  }

  for (const [type, colors] of Object.entries(palettes)) {
    for (const [key, name] of colors) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.color = key;
      button.dataset.palette = type;
      button.textContent = key === 'default' ? '∅' : 'A';
      button.title = name;
      button.setAttribute('aria-label', (type === 'ink' ? '글자색 ' : '배경색 ') + name);
      if (key !== 'default') button.classList.add('note-' + type + '-' + key);
      menu.querySelector('[data-colors="' + type + '"]').append(button);
    }
  }

  area.addEventListener('mousedown', (event) => {
    caretColumn = undefined;
    if (event.target.closest('.block-handle')) event.preventDefault();
  });
  area.addEventListener('click', (event) => {
    const handle = event.target.closest('.block-handle');
    if (!handle) return;
    const block = blockIn(handle.closest('.editor-row'));
    const current = window.getSelection();
    selection = !current.isCollapsed && current.rangeCount && block.contains(current.getRangeAt(0).commonAncestorContainer)
      ? current.getRangeAt(0).cloneRange() : null;
    active = block;
    closeCommands();
    showMenu(menuBlock === block ? undefined : block);
    if (menuBlock && event.detail === 0) menu.querySelector('button').focus();
  });
  menu.addEventListener('mousedown', (event) => { if (event.target.closest('button')) event.preventDefault(); });
  menu.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    const block = menuBlock;
    if (!button || !block) return;
    if (button.dataset.blockType) { active = block; changeType(button.dataset.blockType); return; }
    if (button.dataset.palette) formatColor(block, button.dataset.palette, button.dataset.color);
    else if (button.dataset.mark) {
      const range = selection?.commonAncestorContainer && block.contains(selection.commonAncestorContainer)
        ? selection : document.createRange();
      if (range !== selection) range.selectNodeContents(block);
      const mark = button.dataset.mark;
      if (mark === 'code') {
        const inline = document.createElement('code');
        inline.textContent = range.toString();
        range.deleteContents();
        range.insertNode(inline);
      } else {
        block.focus();
        const current = window.getSelection();
        current.removeAllRanges();
        current.addRange(range);
        document.execCommand(mark);
      }
    }
    showMenu();
    focus(block);
    updateOutline();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!menu.contains(event.target) && !event.target.closest('.block-handle')) showMenu();
    if (!blockEditor.contains(event.target)) closeCommands();
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const handle = row(menuBlock).querySelector('.block-handle');
      showMenu();
      handle.focus();
    }
  });

  title?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !area.getClientRects().length) return;
    event.preventDefault();
    focus(blockIn(area.firstElementChild));
  });

  function load(value) {
    clearUploads();
    source = value;
    reload();
  }

  for (const upload of images) addUpload(upload);
  reload();
  return {
    value: serialize,
    images() {
      const used = new Set([...area.querySelectorAll('img[src]')].map((image) => image.getAttribute('src')));
      return [...uploads].filter(([src]) => used.has(src)).map(([, { path, file }]) => ({ path, file }));
    },
    previewImages(container) {
      for (const image of container.querySelectorAll('img[src]')) {
        const upload = uploads.get(image.getAttribute('src'));
        if (upload) image.srcset = URL.createObjectURL(upload.file);
      }
    },
    clear: () => load(''),
    load,
  };
}
