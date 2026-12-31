import {
  categoriesFile, noteFile, openRepository, profileFile, readNote, signIn, writeNote,
} from './repository.js';
import { session, signOut } from './session.js';
import { defaultThumbnail, imagePath, imageUrl, inputImage, markdown, publicPath, showCommit, thumbnailGroupsByName } from './presentation.js';
import { startProfileEditor } from './profile.js';

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const text = (selector, value) => {
  const element = document.querySelector(selector);
  if (element) element.textContent = value;
};
const settings = new URLSearchParams(location.search);
const requestedId = settings.get('note');
const mode = settings.get('action');
const returnUrl = new URL(settings.get('from') || publicPath(), location.origin);
const returnPath = returnUrl.origin === location.origin && returnUrl.pathname.startsWith(publicPath()) &&
  !returnUrl.pathname.startsWith(publicPath('admin/')) ? returnUrl.pathname : publicPath();
const draftKey = 'tech-notes.draft.' + (settings.get('category') || 'new');

export function startEditor() {
  const root = document.getElementById('tn-flow-editor');
  const login = document.querySelector('[data-admin-login]');
  const button = login.querySelector('[data-login]');
  const origin = import.meta.env.PUBLIC_CMS_AUTH_URL?.trim();
  let opening = false;

  async function open() {
    if (opening) return;
    opening = true;
    button.disabled = true;
    text('[data-login-status]', 'GitHub에서 최신 내용을 불러오는 중입니다.');
    try {
      const repo = await openRepository();
      const [categories, profile] = await Promise.all([repo.read(categoriesFile), repo.read(profileFile)]).then(
        (files) => files.map((file) => JSON.parse(file)),
      );
      const isProfile = mode === 'profile';
      if (mode === 'edit' && (!requestedId || !repo.notes.some(({ path }) => path === noteFile(requestedId)))) {
        throw new Error('수정할 글을 찾을 수 없습니다.');
      }
      const note = mode === 'edit' ? readNote(await repo.read(noteFile(requestedId))) : null;
      for (const panel of root.querySelectorAll('[data-admin-panel]')) {
        panel.hidden = panel.dataset.adminPanel !== (isProfile ? 'profile' : 'article');
      }
      root.querySelector('[data-return-reader]').onclick = () => location.assign(returnPath);
      root.querySelector('[data-sign-out]').onclick = () => { signOut(); location.assign(publicPath()); };
      if (isProfile) startProfileEditor(root, profile, repo);
      else startWriter(root, { categories, profile, repo, note });
      login.hidden = true;
      root.hidden = false;
    } catch (error) {
      text('[data-login-status]', error.message);
    } finally {
      button.disabled = false;
      opening = false;
    }
  }

  button.addEventListener('click', async () => {
    if (!origin) return;
    button.disabled = true;
    text('[data-login-status]', 'GitHub 로그인 창에서 계정을 확인하세요.');
    try {
      await signIn(origin);
      await open();
    } catch (error) {
      text('[data-login-status]', error.message);
    } finally {
      button.disabled = false;
    }
  });

  if (session()) void open();
  else if (!origin) {
    button.disabled = true;
    text('[data-login-status]', '배포 환경에 GitHub 로그인 주소가 설정되지 않았습니다.');
  }
}

function startWriter(root, { categories, profile, repo, note }) {
  const fields = Object.fromEntries([...root.querySelectorAll('[data-field]')].map((field) => [field.dataset.field, field]));
  const preview = root.querySelector('[data-display-preview]');
  const listPreview = root.querySelector('[data-list-preview]');
  const articlePreview = root.querySelector('[data-article-preview]');
  const publish = root.querySelector('[data-action="publish"]');
  const previewToggle = root.querySelector('[data-action="preview"]');
  const thumbnail = root.querySelector('[data-thumbnail]');
  const status = root.querySelector('[data-status]');
  const outline = root.querySelector('[data-outline]');
  const fileInput = root.querySelector('[data-image-input]');
  let chosen = note?.data.thumbnail ?? '';
  let uploaded;
  let uploadedUrl;
  let selectedView = '';
  let listRequest;
  let committed = false;
  const pendingLabels = new Map();

  text('[data-saved-profile][data-profile-output="name"]', profile.name);
  for (const element of root.querySelectorAll('[data-photo-initial][data-saved-profile]')) {
    element.textContent = profile.name.slice(0, 1);
  }
  for (const element of root.querySelectorAll('[data-photo-image][data-saved-profile]')) {
    if (profile.avatar) { element.src = imageUrl(profile.avatar); element.hidden = false; }
  }
  for (const element of root.querySelectorAll('[data-saved-profile][data-profile-output="name"]')) {
    element.textContent = profile.name;
  }

  for (const { id, name } of categories) fields.category.add(new Option(name, id));
  if (note) {
    fields.title.value = note.data.title;
    fields.summary.value = note.data.summary;
    fields.category.value = note.data.category;
    fields.body.value = note.body;
    text('[data-writer-heading]', '글 수정');
    text('[data-admin-panel="article"].pill', '글 수정');
    root.querySelector('[data-action="save"]').hidden = true;
    publish.textContent = '변경사항 저장';
  } else {
    fields.category.value = settings.get('category') ?? '';
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey));
      if (draft) {
        for (const [key, field] of Object.entries(fields)) field.value = draft[key] ?? field.value;
        chosen = draft.thumbnail || '';
        if (draft.upload) {
          const data = draft.upload;
          const bytes = Uint8Array.from(atob(data.base64), (char) => char.charCodeAt(0));
          uploaded = { path: data.path, file: new File([bytes], data.name, { type: data.type }) };
          uploadedUrl = URL.createObjectURL(uploaded.file);
        }
        status.textContent = '이 브라우저에 저장한 초안을 불러왔습니다.';
      }
    } catch {
      status.textContent = '저장한 초안을 불러오지 못했습니다.';
    }
  }

  function updateThumbnail() {
    thumbnail.src = uploadedUrl || imageUrl(chosen);
    thumbnail.hidden = false;
    root.querySelector('[data-no-thumbnail]').hidden = true;
    text('[data-thumbnail-label]', uploaded?.file.name || pendingLabels.get(chosen) || (chosen ? '저장된 썸네일' : '기본'));
    for (const tile of root.querySelectorAll('[data-thumbnail-choice]')) {
      tile.setAttribute('aria-pressed', String(!uploaded && tile.dataset.thumbnailChoice === chosen));
    }
  }

  function setThumbnail(path) {
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    uploaded = undefined;
    uploadedUrl = undefined;
    fileInput.value = '';
    chosen = path;
    updateThumbnail();
  }

  function addTiles(groupName, selector) {
    const container = root.querySelector(selector);
    const items = thumbnailGroupsByName[groupName];
    const options = groupName === 'thumbnail' ? [{ id: '', label: '기본' }, ...items] : items;
    for (const { id, label } of options) {
      const path = id ? imagePath(id) : '';
      pendingLabels.set(path, label);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'thumb-option';
      tile.dataset.thumbnailChoice = path;
      const image = new Image();
      image.src = imageUrl(path);
      image.alt = '';
      const caption = document.createElement('span');
      caption.textContent = label;
      tile.append(image, caption);
      tile.addEventListener('click', () => { setThumbnail(path); void renderPreview(selectedView); });
      container.append(tile);
    }
  }

  addTiles('thumbnail', '[data-thumbnail-grid]');
  addTiles('default-thumbnail', '[data-default-thumbnail-grid]');
  fileInput.addEventListener('change', async () => {
    try {
      const next = inputImage(fileInput);
      if (!next) return;
      await createImageBitmap(next.file).then((image) => image.close());
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
      uploaded = next;
      uploadedUrl = URL.createObjectURL(next.file);
      updateThumbnail();
      void renderPreview(selectedView);
    } catch (error) { status.textContent = error.message; }
  });

  function updateOutline() {
    const body = fields.body.value;
    const offsets = [0, ...[...body.matchAll(/\n/g)].map(({ index }) => index + 1)];
    const tokens = markdown.parse(body, {});
    outline.replaceChildren();
    tokens.forEach((token, index) => {
      if (token.type !== 'heading_open' || !['h2', 'h3'].includes(token.tag)) return;
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = tokens[index + 1].content;
      button.addEventListener('click', async () => {
        await renderPreview('');
        const offset = offsets[token.map[0]];
        const input = fields.body;
        input.focus();
        input.setSelectionRange(offset, offset);
        const original = input.value;
        input.value = body.slice(0, offset);
        const before = input.scrollHeight;
        input.value = original;
        input.setSelectionRange(offset, offset);
        input.scrollTop = Math.max(0, before - input.clientHeight / 2);
      });
      if (token.tag === 'h3') item.style.paddingInlineStart = '1rem';
      item.append(button);
      outline.append(item);
    });
  }

  function values() {
    const values = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value]));
    return { ...values, thumbnail: uploaded?.path || chosen || defaultThumbnail };
  }

  function listRow(post) {
    const li = document.createElement('li');
    const row = document.createElement('div');
    row.className = 'post-row';
    const artwork = document.createElement('span');
    artwork.className = 'thumbnail';
    const image = new Image();
    image.alt = '';
    image.src = imageUrl(post.thumbnail);
    artwork.append(image);
    const copy = document.createElement('span');
    const title = document.createElement('strong');
    title.className = 'post-title';
    title.textContent = post.title || '제목 없는 글';
    const summary = document.createElement('span');
    summary.className = 'post-summary';
    summary.textContent = post.summary;
    const date = document.createElement('span');
    date.className = 'post-meta';
    date.textContent = post.published;
    copy.append(title, summary, date);
    row.append(artwork, copy);
    li.append(row);
    return li;
  }

  async function renderPreview(view) {
    selectedView = view;
    const active = Boolean(view);
    root.querySelector('[data-preview-toggle]').classList.toggle('preview-open', active);
    preview.hidden = !active;
    for (const element of root.querySelector('[data-preview-toggle]').children) {
      if (element !== preview) element.hidden = active;
    }
    previewToggle.setAttribute('aria-pressed', String(active));
    previewToggle.textContent = active ? '편집' : '미리보기';
    if (!active) return;
    for (const button of preview.querySelectorAll('[data-preview-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.previewMode === view));
    }
    articlePreview.hidden = view !== 'article';
    listPreview.hidden = view === 'article';
    const draft = values();
    const category = categories.find(({ id }) => id === draft.category);
    if (view === 'article') {
      text('[data-output="category"]', category?.name || '');
      text('[data-output="title"]', draft.title || '제목 없는 글');
      root.querySelector('[data-output="body"]').innerHTML = markdown.render(draft.body);
      return;
    }

    listPreview.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = view === 'all' ? '전체 글' : category?.name || '카테고리 목록';
    listPreview.append(title);
    if (view === 'category' && !category) {
      listPreview.append('편집 화면에서 카테고리를 선택하세요.');
      return;
    }
    const list = document.createElement('ul');
    list.className = 'post-list';
    listPreview.append(list);
    try {
      listRequest ??= fetch(publicPath('note-list.json')).then((response) => {
        if (!response.ok) throw new Error('공개 글 목록을 불러오지 못했습니다.');
        return response.json();
      }).catch((error) => { listRequest = undefined; throw error; });
      const posts = await listRequest;
      if (!list.isConnected) return;
      const published = note?.data.published || today();
      const entries = posts.filter((post) => post.id !== requestedId && (view === 'all' || post.category === draft.category));
      entries.push({ ...draft, id: requestedId ?? '', published, thumbnail: uploadedUrl || draft.thumbnail });
      entries.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
      const index = entries.findIndex((entry) => entry.id === (requestedId ?? ''));
      const start = Math.floor(index / 8) * 8;
      list.append(...entries.slice(start, start + 8).map(listRow));
    } catch (error) {
      if (list.isConnected) list.replaceWith(document.createTextNode(error.message));
    }
  }

  previewToggle.addEventListener('click', () => void renderPreview(selectedView ? '' : 'article'));
  root.querySelector('[data-action="preview-list"]').addEventListener('click', () => void renderPreview('all'));
  for (const button of root.querySelectorAll('[data-preview-mode]')) {
    button.addEventListener('click', () => void renderPreview(button.dataset.previewMode));
  }
  fields.body.addEventListener('input', updateOutline);
  for (const button of root.querySelectorAll('[data-format]')) {
    const formats = { heading: ['## ', '', '소제목'], bold: ['**', '**', '강조'], code: ['`', '`', '코드'], list: ['- ', '', '목록 항목'] };
    button.addEventListener('click', () => {
      const [before, after, placeholder] = formats[button.dataset.format];
      const input = fields.body;
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const selection = input.value.slice(start, end) || placeholder;
      const lineBreak = ['heading', 'list'].includes(button.dataset.format) && start > 0 && input.value[start - 1] !== '\n' ? '\n' : '';
      input.setRangeText(lineBreak + before + selection + after, start, end);
      input.focus();
      input.setSelectionRange(start + lineBreak.length + before.length, start + lineBreak.length + before.length + selection.length);
      updateOutline();
    });
  }

  root.querySelector('[data-action="save"]').addEventListener('click', async () => {
    try {
      const draft = { ...values(), thumbnail: chosen };
      if (uploaded) {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(uploaded.file);
        });
        draft.upload = { path: uploaded.path, name: uploaded.file.name, type: uploaded.file.type, base64: dataUrl.split(',')[1] };
      }
      localStorage.setItem(draftKey, JSON.stringify(draft));
      status.textContent = '초안을 이 브라우저에 저장했습니다.';
    } catch {
      status.textContent = '이 브라우저에 초안을 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.';
    }
  });

  publish.addEventListener('click', async () => {
    if (committed || publish.disabled) return;
    const valuesToSave = values();
    const title = valuesToSave.title.trim();
    const body = valuesToSave.body;
    if (!title || !valuesToSave.category || !body.trim()) {
      status.textContent = '제목, 카테고리, 본문을 입력하세요.';
      return;
    }
    publish.disabled = true;
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const summary = valuesToSave.summary.trim() || title;
      const data = { ...note?.data, title, summary, category: valuesToSave.category,
        published: note?.data.published || today(), thumbnail: valuesToSave.thumbnail };
      if (note) data.updated = today();
      if (!note) data.draft = false;
      const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
      const id = requestedId && note ? requestedId : (slug || 'note') + '-' + crypto.randomUUID().slice(0, 8);
      const changes = [{ path: noteFile(id), text: writeNote({ data, body }) }];
      if (uploaded) changes.push({ path: 'public/' + uploaded.path, file: uploaded.file });
      const result = await repo.commit('docs(content): 글 ' + (note ? '수정' : '발행'), changes);
      committed = true;
      if (!note) {
        try { localStorage.removeItem(draftKey); } catch { /* The commit already succeeded. */ }
      }
      showCommit(status, result, publicPath('notes/' + id.split('/').map(encodeURIComponent).join('/') + '/'));
    } catch (error) {
      status.textContent = error.message;
      publish.disabled = false;
    }
  });

  updateOutline();
  updateThumbnail();
  void renderPreview('');
}
