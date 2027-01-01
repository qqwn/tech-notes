import { markdown, prepareImage, publicPath } from './presentation.js';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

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
const shortcuts = { '#': 'h1', '##': 'h2', '###': 'h3', '-': 'bullet', '1.': 'ordered', '>': 'quote' };
const tick = String.fromCharCode(96);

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
    const content = block.innerText;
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
  const imageButton = root.querySelector('[data-body-image-add]');
  const imageInput = root.querySelector('[data-body-image]');
  const inlineToggle = root.querySelector('[data-inline-toggle]');
  const inlineMenu = root.querySelector('[data-inline-options]');
  const originals = new WeakMap();
  const uploads = new Map();
  let source = initialBody;
  let baseline = '';
  let active;
  let selection;
  let commandIndex = 0;
  let commandBlock;

  function focus(block) {
    block.focus();
    window.getSelection().collapse(block, block.childNodes.length);
  }

  function signature() {
    return [...area.querySelectorAll(':scope > [data-block]')].map((block) => block.dataset.block + ':' + block.innerHTML).join('\u0000');
  }

  function serialize() {
    if (signature() === baseline) return source;
    return [...area.querySelectorAll(':scope > [data-block]')].map((block) => {
      const original = originals.get(block);
      if (original?.html === block.innerHTML && original.type === block.dataset.block) return original.source;
      return writeBlock(block);
    }).filter((part) => part.trim()).join('\n\n');
  }

  function updateOutline() {
    const headings = [...area.querySelectorAll(':scope > [data-block]')].flatMap((block) => {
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

  function reload() {
    area.replaceChildren();
    for (const [block, original] of readBlocks(source)) {
      for (const image of block.querySelectorAll('img[src]')) {
        const upload = uploads.get(image.getAttribute('src'));
        if (upload) image.srcset = upload.previewUrl;
      }
      originals.set(block, { html: block.innerHTML, type: block.dataset.block, source: original });
      area.append(block);
    }
    area.append(newBlock());
    baseline = signature();
    active = area.firstElementChild;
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
      let block = active?.isConnected ? active : area.lastElementChild;
      for (const upload of prepared) {
        if (block.dataset.block !== 'paragraph' || block.textContent.trim() || block.querySelector('img')) {
          const next = newBlock();
          block.after(next);
          block = next;
        }
        const image = document.createElement('img');
        const src = addUpload(upload);
        image.srcset = uploads.get(src).previewUrl;
        image.src = src;
        image.alt = upload.file.name.replace(/\.[^.]+$/, '').replace(/\s+/g, ' ').trim() || '사진';
        block.replaceChildren(image);
      }
      const next = block.nextElementSibling || newBlock();
      if (!next.isConnected) block.after(next);
      focus(next);
      closeCommands();
    } catch (error) {
      onImageError?.(error.message);
    }
  }

  imageButton.onmousedown = (event) => event.preventDefault();
  imageButton.onclick = () => imageInput.click();
  imageInput.onchange = () => {
    insertImages(imageInput.files);
    imageInput.value = '';
  };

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
    const block = active?.isConnected ? active : area.lastElementChild;
    if (clear || type === 'divider') block.replaceChildren();
    if (type === 'code' || type === 'raw') block.textContent = block.innerText;
    typeBlock(block, type);
    if (type === 'divider') {
      const next = block.nextElementSibling?.closest('[data-block]') || newBlock();
      if (!next.isConnected) block.after(next);
      focus(next);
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
    const shortcut = block.dataset.block === 'paragraph' && /^(#{1,3})[ \t]+([^\r\n]*)$|^(##)([^#\s][^\r\n]*)$/.exec(block.textContent);
    if (shortcut) {
      active = block;
      block.textContent = shortcut[2] ?? shortcut[4];
      changeType(shortcuts[shortcut[1] ?? shortcut[3]]);
    }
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
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  });
  area.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    const block = event.target.closest('[data-block]');
    if (!block) return;
    const type = block.dataset.block;
    const range = window.getSelection();
    if (!commands.hidden && ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) {
      event.preventDefault();
      if (event.key === 'Escape') closeCommands();
      else if (event.key === 'Enter') commands.children[commandIndex].click();
      else {
        commandIndex = (commandIndex + commands.children.length + (event.key === 'ArrowDown' ? 1 : -1)) % commands.children.length;
        markCommand();
        commands.children[commandIndex].scrollIntoView({ block: 'nearest' });
      }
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
      block.after(next);
      focus(next);
      updateOutline();
    } else if (event.key === 'Backspace' && range.isCollapsed && (type === 'divider' || !block.textContent)) {
      event.preventDefault();
      const previous = block.previousElementSibling?.closest('[data-block]');
      if (previous) { block.remove(); focus(previous); }
      else changeType('paragraph', true);
      updateOutline();
    }
  });

  for (const button of root.querySelectorAll('[data-block-type]')) {
    button.onmousedown = (event) => event.preventDefault();
    button.onclick = () => changeType(button.dataset.blockType);
  }

  function showInline(open) {
    inlineMenu.hidden = !open;
    inlineToggle.setAttribute('aria-expanded', String(open));
  }

  document.addEventListener('selectionchange', () => {
    const current = window.getSelection();
    const block = current.anchorNode?.parentElement?.closest('[data-block]');
    if (block && area.contains(block)) {
      selection = current.isCollapsed || !block.contains(current.focusNode) || block.contentEditable !== 'true'
        ? null : current.getRangeAt(0).cloneRange();
    }
  });
  inlineToggle.onmousedown = (event) => event.preventDefault();
  inlineToggle.onclick = (event) => {
    showInline(inlineMenu.hidden);
    if (!inlineMenu.hidden && event.detail === 0) inlineMenu.querySelector('button').focus();
  };
  for (const button of inlineMenu.querySelectorAll('[data-mark]')) {
    button.onmousedown = (event) => event.preventDefault();
    button.onclick = () => {
      showInline(false);
      if (!selection || !area.contains(selection.commonAncestorContainer)) return;
      const range = selection;
      const mark = button.dataset.mark;
      if (mark === 'mark' || mark === 'code') {
        const existing = range.startContainer.parentElement.closest(mark);
        if (existing?.contains(range.endContainer)) {
          existing.replaceWith(...existing.childNodes);
        } else {
          const span = document.createElement(mark);
          span.append(range.extractContents());
          range.insertNode(span);
          range.selectNodeContents(span);
        }
      } else {
        const current = window.getSelection();
        current.removeAllRanges();
        current.addRange(range);
        document.execCommand(mark);
      }
      updateOutline();
    };
  }
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.inline-format')) showInline(false);
    if (!blockEditor.contains(event.target)) closeCommands();
  });
  inlineMenu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { showInline(false); inlineToggle.focus(); }
  });

  title?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !area.getClientRects().length) return;
    event.preventDefault();
    focus(area.firstElementChild);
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
