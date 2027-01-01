const scrollEdge = 72;

export function startBlockSelection({ area, blockIn, createRow, write, focus, onStart, onChange, onError }) {
  const selectedClass = 'is-selected';
  let anchor;
  let head;
  let copied;
  let undo;

  const rows = () => [...area.children];
  const selected = () => rows().filter((entry) => entry.classList.contains(selectedClass));

  function clear() {
    for (const entry of selected()) entry.classList.remove(selectedClass);
    anchor = head = undefined;
  }

  function select(from, to = from) {
    const all = rows();
    const [start, end] = [all.indexOf(from), all.indexOf(to)].sort((a, b) => a - b);
    if (from !== anchor || to !== head) {
      onStart();
      all.forEach((entry, index) => entry.classList.toggle(selectedClass, index >= start && index <= end));
      anchor = from;
      head = to;
    }
    window.getSelection().removeAllRanges();
    area.focus({ preventScroll: true });
  }

  // Blocks are moved or removed without the browser's undo history, so the last change is kept here.
  function change(mutate, picked) {
    const before = rows();
    mutate();
    if (!area.children.length) area.append(createRow());
    undo = { before, after: rows(), picked };
    onChange();
  }

  function restore() {
    const now = rows();
    if (!undo || undo.after.length !== now.length || undo.after.some((entry, index) => entry !== now[index])) return false;
    const { before, picked } = undo;
    undo = undefined;
    area.replaceChildren(...before);
    onChange();
    clear();
    const kept = picked.filter((entry) => entry.isConnected);
    if (kept.length) select(kept[0], kept.at(-1));
    return true;
  }

  function remove() {
    const picked = selected();
    const near = picked[0].previousElementSibling ?? picked.at(-1).nextElementSibling;
    clear();
    change(() => picked.forEach((entry) => entry.remove()), picked);
    focus(blockIn(near ?? area.firstElementChild));
  }

  async function copy() {
    const text = selected().map((entry) => write(blockIn(entry))).filter((part) => part.trim()).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      copied = text;
      return true;
    } catch {
      onError?.('블록을 복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.');
      return false;
    }
  }

  function insert(entries, target) {
    const last = selected().at(-1) ?? target?.closest('.editor-row') ?? area.lastElementChild;
    const block = blockIn(last);
    const empty = block.dataset.block === 'paragraph' && !block.textContent && !block.querySelector('img');
    clear();
    change(() => {
      last.after(...entries);
      if (empty) last.remove();
    }, [last]);
    select(entries[0], entries.at(-1));
  }

  function rowAt(y) {
    return rows().find((entry) => y < entry.getBoundingClientRect().bottom) ?? area.lastElementChild;
  }

  function track(event, { move, end }) {
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let point = event;
    let frame;
    function finish(cancelled) {
      listeners.abort();
      cancelAnimationFrame(frame);
      end?.(cancelled);
    }
    function scroll() {
      const distance = point.clientY < scrollEdge ? point.clientY - scrollEdge
        : Math.max(0, point.clientY - window.innerHeight + scrollEdge);
      if (distance && move(point)) window.scrollBy(0, distance / 5);
      frame = requestAnimationFrame(scroll);
    }
    document.addEventListener('pointermove', (next) => {
      if (next.pointerId !== event.pointerId) return;
      point = next;
      if (move(next)) next.preventDefault();
    }, options);
    document.addEventListener('pointerup', (next) => { if (next.pointerId === event.pointerId) finish(false); }, options);
    document.addEventListener('pointercancel', (next) => { if (next.pointerId === event.pointerId) finish(true); }, options);
    document.addEventListener('keydown', (next) => {
      if (next.key !== 'Escape') return;
      next.preventDefault();
      next.stopPropagation();
      finish(true);
    }, { ...options, capture: true });
    frame = requestAnimationFrame(scroll);
  }

  const dropLine = document.createElement('div');
  dropLine.className = 'drop-line';

  function press(event, handle) {
    const entry = handle.closest('.editor-row');
    const picked = entry.classList.contains(selectedClass) ? selected() : [entry];
    if (picked.length === 1) clear();
    if (event.button) return;
    let moving = false;
    let before;
    track(event, {
      move({ clientX, clientY }) {
        if (!moving && Math.hypot(clientX - event.clientX, clientY - event.clientY) < 5) return false;
        if (!moving) {
          moving = true;
          onStart();
          for (const item of picked) item.classList.add('is-moving');
          area.after(dropLine);
        }
        const all = rows();
        before = all.find((item) => {
          const box = item.getBoundingClientRect();
          return clientY < box.top + box.height / 2;
        });
        const edge = before ? before.getBoundingClientRect().top : all.at(-1).getBoundingClientRect().bottom;
        dropLine.style.top = edge - area.parentElement.getBoundingClientRect().top + 'px';
        return true;
      },
      end(cancelled) {
        if (!moving) return;
        dropLine.remove();
        for (const item of picked) item.classList.remove('is-moving');
        // The click that follows a drag must not open the block menu.
        const stop = (click) => { click.preventDefault(); click.stopImmediatePropagation(); };
        window.addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', stop, { capture: true }));
        if (cancelled) return;
        while (picked.includes(before)) before = before.nextElementSibling ?? undefined;
        if ((picked.at(-1).nextElementSibling ?? undefined) !== before) {
          change(() => { for (const item of picked) area.insertBefore(item, before ?? null); }, picked);
        }
        clear();
        select(picked[0], picked.at(-1));
      },
    });
  }

  area.tabIndex = -1;
  document.addEventListener('pointerdown', (event) => {
    if (!area.contains(event.target)) clear();
  });
  area.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.block-handle');
    if (handle) { press(event, handle); return; }
    clear();
    const start = event.target.closest('.editor-row');
    if (!start || event.button || event.pointerType !== 'mouse' || event.target.closest('button, .code-header')) return;
    let selecting = false;
    track(event, {
      move({ clientY }) {
        const current = rowAt(clientY);
        if (!selecting && current === start) return false;
        selecting = true;
        select(start, current);
        return true;
      },
    });
  });
  area.addEventListener('focusin', (event) => {
    if (event.target.closest('[data-block]')) clear();
  });
  area.addEventListener('input', () => { undo = undefined; });
  area.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    const command = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (command && !event.shiftKey && key === 'z' && restore()) { event.preventDefault(); return; }
    if (event.target !== area || !head) return;
    if (command && key === 'a') select(area.firstElementChild, area.lastElementChild);
    else if (command && key === 'c') void copy();
    else if (command && key === 'x') void copy().then((done) => { if (done && head) remove(); });
    else if (['Backspace', 'Delete'].includes(event.key)) remove();
    else if (event.key === 'Enter') focus(blockIn(head));
    else if (event.key === 'Escape') clear();
    else if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      const next = head[event.key === 'ArrowDown' ? 'nextElementSibling' : 'previousElementSibling'] ?? head;
      select(event.shiftKey ? anchor : next, next);
      next.scrollIntoView({ block: 'nearest' });
    } else return;
    event.preventDefault();
  });

  return { select, insert, isCopied: (text) => Boolean(text) && text.replaceAll('\r\n', '\n') === copied };
}
