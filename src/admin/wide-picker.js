let openPicker;

export function createWidePicker(root, { label, options, value, onChange, compact = false }) {
  root.classList.add('wide-picker');
  root.classList.toggle('wide-picker--compact', compact);
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'wide-picker-trigger';
  const caption = document.createElement('span');
  trigger.append(caption);
  const list = document.createElement('div');
  list.hidden = true;
  list.className = 'wide-picker-list';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', label + ' 목록');
  const heading = document.createElement('p');
  heading.textContent = label;
  list.append(heading);
  const buttons = new Map();

  function refresh(next) {
    value = next;
    caption.textContent = options.find(({ key }) => key === value)?.label || label;
    trigger.setAttribute('aria-label', label + ' 선택, ' + caption.textContent);
    trigger.setAttribute('aria-expanded', String(!list.hidden));
    for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(value === key));
  }

  function close(restoreFocus = false) {
    list.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (openPicker === picker) openPicker = undefined;
    if (restoreFocus) trigger.focus();
  }

  function show() {
    openPicker?.close();
    openPicker = picker;
    list.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
  }

  const picker = { root, close, refresh };
  for (const { key, label: text } of options) {
    const button = document.createElement('button');
    button.type = 'button';
    const check = document.createElement('span');
    check.setAttribute('aria-hidden', 'true');
    check.className = 'wide-picker-check';
    check.textContent = '✓';
    button.append(text, check);
    button.onclick = () => {
      refresh(key);
      onChange(key);
      close(true);
    };
    list.append(button);
    buttons.set(key, button);
  }

  trigger.onclick = () => { if (list.hidden) show(); else close(); };
  trigger.onkeydown = (event) => {
    if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); close(); }
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (list.hidden) show();
    (buttons.get(value) || buttons.values().next().value)?.focus();
  };
  list.onkeydown = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const items = [...buttons.values()];
    const next = items.indexOf(event.target) + (event.key === 'ArrowDown' ? 1 : -1);
    items[(next + items.length) % items.length]?.focus();
  };
  root.append(trigger, list);
  refresh(value);
  return picker;
}

document.addEventListener('pointerdown', (event) => {
  if (openPicker && !openPicker.root.contains(event.target)) openPicker.close();
});
document.addEventListener('focusin', (event) => {
  if (openPicker && !openPicker.root.contains(event.target)) openPicker.close();
});
