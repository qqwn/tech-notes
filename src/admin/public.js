import { categoryIcons, categorySvg } from '../lib/category-icons.js';
import { categoryColorKey, categoryColors, nextCategoryColor, setCardCategory } from '../lib/category-colors.js';
import { session, signOut } from './session.js';

export function startPublicManagement() {
  if (!session()) return;
  for (const control of document.querySelectorAll('[data-owner]')) control.hidden = false;
  document.querySelector('.site-header [data-sign-out]')?.addEventListener('click', () => {
    signOut();
    location.reload();
  });

  const sidebar = document.querySelector('.category-nav');
  if (!sidebar) return;

  const panel = document.createElement('div');
  panel.className = 'category-editor-panel';
  const menuTemplate = sidebar.querySelector('[data-category-actions]');
  const rowTemplate = sidebar.querySelector('[data-category-row-template]');
  const list = sidebar.querySelector('ul');
  const mobileToggle = document.querySelector('[data-category-mobile]');
  const sidebarContainer = sidebar.closest('.sidebar');
  let trigger;
  let requestId = 0;

  function setTrigger(control) {
    trigger?.setAttribute('aria-expanded', 'false');
    trigger = control;
    trigger.setAttribute('aria-expanded', 'true');
  }

  function close(focus = trigger) {
    requestId++;
    panel.remove();
    trigger?.setAttribute('aria-expanded', 'false');
    trigger = undefined;
    focus?.focus();
  }

  function mount(control, status) {
    setTrigger(control);
    panel.className = 'category-editor-panel';
    panel.replaceChildren(status);
    control.closest('.category-row, .category-toolbar').after(panel);
    status.textContent = '공부 분야를 불러오는 중입니다.';
  }

  function showMenu(control) {
    if (panel.isConnected && trigger === control) {
      close();
      return;
    }
    requestId++;
    setTrigger(control);
    const menu = menuTemplate.content.firstElementChild.cloneNode(true);
    menu.setAttribute('aria-label', control.getAttribute('aria-label'));
    const id = control.dataset.categoryManage;
    const edit = menu.querySelector('[data-category-edit]');
    const remove = menu.querySelector('[data-category-delete]');
    edit.addEventListener('click', () => open(control, id, 'edit'));
    remove.hidden = id === 'unassigned';
    remove.addEventListener('click', () => open(control, id, 'delete'));
    panel.className = 'category-menu-host';
    panel.replaceChildren(menu);
    control.closest('.category-row').after(panel);
    edit.focus();
  }

  function renderCategories(categories) {
    const current = new Map([...list.children].map((row) => [row.dataset.categoryRow, row]));
    const rows = categories.map(({ id, name, icon }) => {
      const row = current.get(id) || rowTemplate.content.firstElementChild.cloneNode(true);
      row.dataset.categoryRow = id;
      const link = row.querySelector('a');
      link.href = sidebar.dataset.categoryBase + encodeURIComponent(id) + '/';
      link.querySelector('[data-category-name]').textContent = name;
      const iconHost = document.createElement('span');
      iconHost.className = 'icon';
      iconHost.setAttribute('aria-hidden', 'true');
      iconHost.innerHTML = categorySvg(icon) || categorySvg('folder');
      link.querySelector('.icon').replaceWith(iconHost);
      const options = row.querySelector('[data-category-manage]');
      options.dataset.categoryManage = id;
      options.setAttribute('aria-label', name + ' 메뉴');
      options.hidden = false;
      return row;
    });
    list.replaceChildren(...rows);
    const byId = new Map(categories.map((category) => [category.id, category]));
    for (const card of document.querySelectorAll('a.post-card[data-category]')) {
      setCardCategory(card, byId.get(card.dataset.category) ?? byId.get('unassigned'));
    }
    document.dispatchEvent(new CustomEvent('categories-updated', { detail: categories }));
  }

  async function open(control, id, action = 'edit') {
    const request = ++requestId;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    mount(control, status);
    try {
      const api = await import('./repository.js');
      const repo = await api.openRepository();
      const stored = JSON.parse(await repo.read(api.categoriesFile));
      if (request !== requestId || !panel.isConnected) return;
      if (id && id !== 'add' && !stored.some((item) => item.id === id)) {
        throw new Error('이 공부 분야를 찾을 수 없습니다. 페이지를 새로고침해 주세요.');
      }
      const category = stored.find((item) => item.id === id);
      panel.replaceChildren();
      status.textContent = '';

      function button(label, callback) {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'manage-action';
        element.textContent = label;
        element.addEventListener('click', () => callback());
        return element;
      }

      const form = document.createElement('form');
      const title = document.createElement('strong');
      title.textContent = category ? category.name + ' 메뉴' : '공부 분야 추가';
      const name = document.createElement('input');
      name.name = 'category-name';
      name.required = true;
      name.maxLength = 40;
      name.setAttribute('aria-label', '공부 분야 이름');
      name.placeholder = '공부 분야 이름';
      name.value = category?.name ?? '';

      const icons = document.createElement('fieldset');
      icons.className = 'category-icon-grid';
      const legend = document.createElement('legend');
      legend.textContent = '아이콘';
      icons.append(legend);
      const currentIcon = category && Object.hasOwn(categoryIcons, category.icon) ? category.icon : 'folder';
      for (const [value, label] of Object.entries(categoryIcons)) {
        const option = document.createElement('label');
        option.title = label;
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'icon';
        input.value = value;
        input.checked = value === currentIcon;
        input.setAttribute('aria-label', label);
        const glyph = document.createElement('span');
        glyph.className = 'icon';
        glyph.setAttribute('aria-hidden', 'true');
        glyph.innerHTML = categorySvg(value) || '';
        option.append(input, glyph);
        icons.append(option);
      }

      const colors = document.createElement('fieldset');
      colors.className = 'category-color-grid';
      const colorLegend = document.createElement('legend');
      colorLegend.textContent = '카드 배경색';
      colors.append(colorLegend);
      const currentColor = category ? categoryColorKey(category) : nextCategoryColor(stored);
      for (const [value, { name, tint, ink }] of Object.entries(categoryColors)) {
        const option = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'color';
        input.value = value;
        input.checked = value === currentColor;
        const swatch = document.createElement('span');
        swatch.className = 'category-color-swatch';
        swatch.style.setProperty('--swatch', tint);
        swatch.style.setProperty('--swatch-ink', ink);
        swatch.setAttribute('aria-hidden', 'true');
        option.append(input, swatch, name);
        colors.append(option);
      }

      function busy(value) {
        for (const input of form.elements) input.disabled = value;
      }

      async function save(message, categories, changes = []) {
        await repo.commit(message, [
          ...changes, { path: api.categoriesFile, text: JSON.stringify(categories, null, 2) + '\n' },
        ]);
        const currentTrigger = trigger;
        renderCategories(categories);
        if (request === requestId) {
          close(currentTrigger?.isConnected ? currentTrigger : sidebar.querySelector('.category-add'));
        }
      }

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const value = name.value.trim();
        if (!value || stored.some((item) => item.id !== id && item.name === value)) {
          status.textContent = '새 이름을 입력하세요. 같은 이름의 공부 분야가 이미 있을 수 있습니다.';
          return;
        }
        const data = new FormData(form);
        const icon = data.get('icon') || 'folder';
        const color = data.get('color') || currentColor;
        busy(true);
        status.textContent = '저장하는 중입니다.';
        try {
          const updated = category
            ? stored.map((item) => item === category ? { ...item, name: value, icon, color } : item)
            : [...stored, { id: 'category-' + crypto.randomUUID().slice(0, 12), name: value, icon, color }];
          await save('docs(content): 공부 분야 ' + (category ? '수정' : '추가'), updated);
        } catch (error) {
          status.textContent = error.message;
          busy(false);
        }
      });

      function edit() {
        form.replaceChildren(title, name, icons, colors);
        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'manage-action';
        submit.textContent = category ? '저장' : '추가';
        form.append(submit, button('취소', close), status);
        name.focus();
      }

      async function confirmDelete() {
        title.textContent = category.name + ' 삭제';
        form.replaceChildren(title, status);
        status.textContent = '이 공부 분야와 연결된 글을 확인하는 중입니다.';
        try {
          const changes = [];
          for (let start = 0; start < repo.notes.length; start += 8) {
            await Promise.all(repo.notes.slice(start, start + 8).map(async ({ path }) => {
              const note = api.readNote(await repo.read(path));
              if (note.data.category !== id) return;
              note.data.category = 'unassigned';
              changes.push({ path, text: api.writeNote(note) });
            }));
          }
          status.textContent = changes.length
            ? '이 공부 분야의 글 ' + changes.length + '편을 미분류로 이동합니다.'
            : '이 공부 분야에 속한 글이 없습니다.';
          const remove = button('삭제 확인', async () => {
            busy(true);
            status.textContent = '삭제하는 중입니다.';
            try {
              const items = stored.filter((item) => item !== category);
              if (changes.length && !items.some((item) => item.id === 'unassigned')) {
                items.push({ id: 'unassigned', name: '미분류', icon: 'folder', color: nextCategoryColor(items) });
              }
              await save('docs(content): 공부 분야 삭제와 글 이동', items, changes);
            } catch (error) {
              status.textContent = error.message;
              busy(false);
            }
          });
          remove.dataset.danger = '';
          form.append(remove, button('취소', close));
          remove.focus();
        } catch (error) {
          status.textContent = error.message;
          form.append(button('닫기', close));
        }
      }

      panel.append(form);
      if (action === 'delete') void confirmDelete();
      else edit();
    } catch (error) {
      if (request !== requestId || !panel.isConnected) return;
      panel.replaceChildren(status);
      status.textContent = error.message;
    }
  }

  sidebar.addEventListener('click', (event) => {
    const control = event.target.closest('[data-category-manage]');
    if (!control) return;
    if (control.dataset.categoryManage !== 'add') showMenu(control);
    else if (panel.isConnected && trigger === control) close();
    else void open(control, 'add');
  });
  function toggleSidebar() {
    const expanded = sidebarContainer.toggleAttribute('data-category-expanded');
    mobileToggle.setAttribute('aria-expanded', String(expanded));
    close(expanded ? sidebar.querySelector('.category-add') : mobileToggle);
  }

  mobileToggle?.addEventListener('click', toggleSidebar);
  sidebar.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (panel.isConnected) {
      event.preventDefault();
      close();
    } else if (sidebarContainer.hasAttribute('data-category-expanded') && mobileToggle?.getClientRects().length) {
      event.preventDefault();
      toggleSidebar();
    }
  });
}
