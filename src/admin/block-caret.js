const rectsOf = (range) => [...range.getClientRects()].filter(({ height }) => height);

function caretRect(block, range) {
  const own = rectsOf(range);
  if (own.length) return own.at(-1);
  const { startContainer: node, startOffset: offset } = range;
  if (node.nodeType === Node.TEXT_NODE && offset) {
    const previous = document.createRange();
    previous.setStart(node, offset - 1);
    previous.setEnd(node, offset);
    const rect = rectsOf(previous).at(-1);
    if (rect) {
      const broken = node.data[offset - 1] === '\n';
      return new DOMRect(broken ? block.getBoundingClientRect().left : rect.right, rect.top + (broken ? rect.height : 0), 0, rect.height);
    }
  }
  const child = node.childNodes?.[offset] ?? node.childNodes?.[offset - 1];
  return (child?.getBoundingClientRect?.().height ? child : block).getBoundingClientRect();
}

function part(block, range, after) {
  const result = document.createRange();
  result.selectNodeContents(block);
  if (after) result.setStart(range.endContainer, range.endOffset);
  else result.setEnd(range.startContainer, range.startOffset);
  return result;
}

// Returns the caret's x position when it is on the block's first or last line.
export function caretAtEdge(block, down) {
  const selection = window.getSelection();
  if (!selection.isCollapsed || !selection.rangeCount || !block.contains(selection.anchorNode)) return null;
  const range = selection.getRangeAt(0);
  const caret = caretRect(block, range);
  const rest = part(block, range, down);
  // Line breaks only take up a line where the block keeps its white space.
  const text = getComputedStyle(block).whiteSpace.startsWith('pre') ? rest.toString() : '';
  // A single line break at the very end does not show a line of its own.
  if (down ? text.replace(/\n$/, '').includes('\n') : text.includes('\n')) return null;
  const middle = caret.top + caret.height / 2;
  const all = document.createRange();
  all.selectNodeContents(block);
  if (rectsOf(all).some(({ top, bottom }) => down ? top > middle : bottom < middle)) return null;
  return caret.left;
}

export function placeCaret(block, x, down) {
  block.focus({ preventScroll: true });
  block.scrollIntoView({ block: 'nearest' });
  const box = block.getBoundingClientRect();
  const style = getComputedStyle(block);
  const all = document.createRange();
  all.selectNodeContents(block);
  const lines = rectsOf(all);
  const half = (parseFloat(style.lineHeight) || 20) / 2;
  const top = lines.length ? Math.min(...lines.map((rect) => rect.top + rect.height / 2)) : box.top + half;
  const bottom = block.textContent.endsWith('\n') || !lines.length
    ? box.bottom - parseFloat(style.paddingBottom) - half : Math.max(...lines.map((rect) => rect.top + rect.height / 2));
  const left = Math.min(Math.max(x, box.left + 1), box.right - 1);
  const y = down ? top : bottom;
  const position = document.caretPositionFromPoint?.(left, y);
  const range = position ? null : document.caretRangeFromPoint?.(left, y);
  const node = position?.offsetNode ?? range?.startContainer;
  const selection = window.getSelection();
  if (node && block.contains(node)) selection.collapse(node, position?.offset ?? range.startOffset);
  else selection.collapse(block, down ? 0 : block.childNodes.length);
}
