import { categoryIcons, categorySvg } from '../lib/category-icons.js';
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
  const dialog = document.createElement('dialog');
  dialog.className = 'category-dialog';
  dialog.setAttribute('aria-label', '카테고리 관리');
  document.body.append(dialog);
  let trigger;

  function close() {
    panel.remove();
    if (dialog.open) dialog.close();
    trigger?.focus();
  }

  function mount(control, mobile) {
    trigger = control;
    panel.replaceChildren();
    if (mobile) {
      dialog.append(panel);
      if (!dialog.open) dialog.showModal();
    } else {
      control.closest('li, .category-toolbar').append(panel);
    }
    panel.setAttribute('aria-live', 'polite');
    panel.textContent = '카테고리를 불러오는 중입니다.';
  }

  async function open(control, id, mobile = false) {
    if (panel.isConnected && trigger === control && !mobile) {
      close();
      return;
    }
    mount(control, mobile);
    try {
      const api = await import('./repository.js');
      const repo = await api.openRepository();
      const stored = JSON.parse(await repo.read(api.categoriesFile));
      if (trigger !== control || !panel.isConnected) return;
      const category = stored.find((item) => item.id === id);
      panel.replaceChildren();

      function button(label, callback) {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'manage-action';
        element.textContent = label;
        element.addEventListener('click', callback);
        return element;
      }

      if (mobile && !id) {
        const label = document.createElement('label');
        label.textContent = '편집할 카테고리 ';
        const select = document.createElement('select');
        select.add(new Option('새 카테고리', 'add'));
        for (const item of stored) select.add(new Option(item.name, item.id));
        label.append(select);
        panel.append(label, button('열기', () => open(control, select.value, true)), button('닫기', close));
        select.focus();
        return;
      }

      const form = document.createElement('form');
      const title = document.createElement('strong');
      title.textContent = category ? category.name + ' 메뉴' : '카테고리 추가';
      const name = document.createElement('input');
      name.name = 'category-name';
      name.required = true;
      name.maxLength = 40;
      name.setAttribute('aria-label', '카테고리 이름');
      name.placeholder = '카테고리 이름';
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

      const status = document.createElement('p');
      status.setAttribute('role', 'status');

      function busy(value) {
        for (const input of form.elements) input.disabled = value;
      }

      async function save(message, categories, changes = []) {
        const commit = await repo.commit(message, [
          ...changes, { path: api.categoriesFile, text: JSON.stringify(categories, null, 2) + '\n' },
        ]);
        form.replaceChildren(status, button('닫기', close));
        status.textContent = '저장했습니다. GitHub Pages에 반영되는 중입니다. ';
        const link = document.createElement('a');
        link.href = commit.url;
        link.textContent = '커밋 보기';
        status.append(link);
      }

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const value = name.value.trim();
        if (!value || stored.some((item) => item.id !== id && item.name === value)) {
          status.textContent = '새 이름을 입력하세요. 같은 이름의 카테고리가 이미 있을 수 있습니다.';
          return;
        }
        const icon = new FormData(form).get('icon') || 'folder';
        busy(true);
        status.textContent = '저장하는 중입니다.';
        try {
          const updated = category
            ? stored.map((item) => item === category ? { ...item, name: value, icon } : item)
            : [...stored, { id: 'category-' + crypto.randomUUID().slice(0, 12), name: value, icon }];
          await save('docs(content): 카테고리 ' + (category ? '수정' : '추가'), updated);
        } catch (error) {
          status.textContent = error.message;
          busy(false);
        }
      });

      function edit() {
        form.replaceChildren(title, name, icons);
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
        status.textContent = '이 카테고리와 연결된 글을 확인하는 중입니다.';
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
            ? '이 카테고리의 글 ' + changes.length + '편을 미분류로 이동합니다.'
            : '이 카테고리에 속한 글이 없습니다.';
          const remove = button('삭제 확인', async () => {
            busy(true);
            status.textContent = '삭제하는 중입니다.';
            try {
              const items = stored.filter((item) => item !== category);
              if (changes.length && !items.some((item) => item.id === 'unassigned')) {
                items.push({ id: 'unassigned', name: '미분류', icon: 'folder' });
              }
              await save('docs(content): 카테고리 삭제와 글 이동', items, changes);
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
      if (!category) edit();
      else {
        form.append(title, button('수정', edit));
        if (category.id !== 'unassigned') form.append(button('삭제', confirmDelete));
        form.append(button('닫기', close));
        form.querySelector('button').focus();
      }
    } catch (error) {
      panel.textContent = error.message;
      if (dialog.open) {
        const closeButton = document.createElement('button');
        closeButton.textContent = '닫기';
        closeButton.addEventListener('click', close);
        panel.append(closeButton);
      }
    }
  }

  for (const control of sidebar.querySelectorAll('[data-category-manage]')) {
    control.addEventListener('click', () => open(control, control.dataset.categoryManage));
  }
  for (const control of document.querySelectorAll('[data-category-mobile]')) {
    control.addEventListener('click', () => open(control, '', true));
  }
  dialog.addEventListener('close', () => {
    panel.remove();
    trigger?.focus();
  });
}
