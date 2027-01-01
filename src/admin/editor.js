import {
  categoriesFile, noteFile, openRepository, profileFile, readNote, signIn, writeNote,
} from './repository.js';
import { session } from './session.js';
import { defaultThumbnail, imageFromDraft, imagePath, imageToDraft, imageUrl, inputImage, publicPath, showCommit, thumbnailGroupsByName } from './presentation.js';
import { startBlocks } from './blocks.js';
import { createWidePicker } from './wide-picker.js';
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
      const isProfile = mode === 'profile';
      if (mode === 'edit' && (!requestedId || !repo.notes.some(({ path }) => path === noteFile(requestedId)))) {
        throw new Error('수정할 글을 찾을 수 없습니다.');
      }
      const data = JSON.parse(await repo.read(isProfile ? profileFile : categoriesFile));
      const note = mode === 'edit' ? readNote(await repo.read(noteFile(requestedId))) : null;
      for (const panel of root.querySelectorAll('[data-admin-panel]')) {
        panel.hidden = panel.dataset.adminPanel !== (isProfile ? 'profile' : 'article');
      }
      for (const button of root.querySelectorAll('[data-return-reader]')) {
        button.onclick = () => location.assign(returnPath);
      }
      if (isProfile) startProfileEditor(root, data, repo);
      else startWriter(root, { categories: data, repo, note });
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
      location.replace(publicPath());
    } catch (error) {
      text('[data-login-status]', error.message);
    } finally {
      button.disabled = false;
    }
  });

  if (session()) {
    if (['write', 'edit', 'profile'].includes(mode)) void open();
    else location.replace(publicPath());
  } else if (!origin) {
    button.disabled = true;
    text('[data-login-status]', '배포 환경에 GitHub 로그인 주소가 설정되지 않았습니다.');
  }
}

function startWriter(root, { categories, repo, note }) {
  const fields = Object.fromEntries([...root.querySelectorAll('[data-field]')].map((field) => [field.dataset.field, field]));
  const preview = root.querySelector('[data-display-preview]');
  const listPreview = root.querySelector('[data-list-preview]');
  const publish = root.querySelector('[data-action="publish"]');
  const deleteButton = root.querySelector('[data-action="delete"]');
  const deleteDialog = root.querySelector('[data-delete-dialog]');
  const saveDraft = root.querySelector('[data-action="save"]');
  const thumbnail = root.querySelector('[data-thumbnail]');
  const status = root.querySelector('[data-status]');
  const draftSaved = root.querySelector('[data-draft-saved]');
  let draftSavedTimer;
  const fileInput = root.querySelector('[data-image-input]');
  let chosen = note?.data.thumbnail ?? '';
  let fallback = defaultThumbnail;
  let uploaded;
  let uploadedUrl;
  let selectedView = '';
  let listRequest;
  let committed = false;
  let busy = false;
  let initialBody = note?.body ?? '';
  let bodyImages = [];
  const pendingLabels = new Map();

  for (const { id, name } of categories) fields.category.add(new Option(name, id));
  if (note) {
    fields.title.value = note.data.title;
    fields.summary.value = note.data.summary;
    fields.category.value = note.data.category;
    saveDraft.hidden = true;
    root.querySelector('.meta-fold').hidden = true;
    publish.textContent = '저장';
    publish.parentElement.hidden = true;
    deleteButton.before(publish);
  } else {
    fields.category.value = settings.get('category') ?? '';
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey));
      if (draft) {
        for (const [key, field] of Object.entries(fields)) field.value = draft[key] ?? field.value;
        initialBody = draft.body ?? '';
        bodyImages = (draft.bodyImages ?? []).map(imageFromDraft);
        chosen = draft.thumbnail || '';
        fallback = draft.fallback || defaultThumbnail;
        if (draft.upload) {
          uploaded = imageFromDraft(draft.upload);
          uploadedUrl = URL.createObjectURL(uploaded.file);
        }
        status.textContent = '이 브라우저에 저장한 초안을 불러왔습니다.';
      }
    } catch {
      status.textContent = '저장한 초안을 불러오지 못했습니다.';
    }
  }

  const categoryPicker = createWidePicker(root.querySelector('[data-category-picker]'), {
    label: '카테고리', options: Array.from(fields.category.options, ({ value, text }) => ({ key: value, label: text })),
    value: fields.category.value, compact: true,
    onChange(value) {
      fields.category.value = value;
      fields.category.dispatchEvent(new Event('input'));
    },
  });

  function updateThumbnail() {
    thumbnail.src = uploadedUrl || imageUrl(chosen || fallback);
    thumbnail.hidden = false;
    root.querySelector('[data-no-thumbnail]').hidden = true;
    text('[data-thumbnail-label]', uploaded?.file.name || pendingLabels.get(chosen) || (chosen ? '저장된 썸네일' : '기본'));
    for (const tile of root.querySelectorAll('[data-thumbnail-choice]')) {
      const selected = tile.hasAttribute('data-fallback') ? tile.dataset.thumbnailChoice === fallback
        : !uploaded && tile.dataset.thumbnailChoice === chosen;
      tile.setAttribute('aria-pressed', String(selected));
      if (tile.dataset.thumbnailChoice === '') tile.querySelector('img').src = imageUrl(fallback);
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
      const isFallback = groupName === 'default-thumbnail';
      tile.toggleAttribute('data-fallback', isFallback);
      const image = new Image();
      image.src = imageUrl(path);
      image.alt = '';
      const caption = document.createElement('span');
      caption.textContent = label;
      tile.append(image, caption);
      tile.addEventListener('click', () => {
        if (isFallback) {
          fallback = path;
          updateThumbnail();
        } else setThumbnail(path);
        void renderPreview(selectedView);
      });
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

  const outline = root.querySelector('[data-outline]').parentElement;
  const bodyEditor = startBlocks(root, initialBody, {
    images: bodyImages,
    onImageError: (message) => { status.textContent = message; },
    onOutline(count) {
      outline.hidden = !count;
      outline.parentElement.classList.toggle('article-grid--single', !count);
    },
  });

  function resizeTitle() {
    if (!fields.title.clientWidth) return;
    fields.title.style.height = 'auto';
    fields.title.style.height = fields.title.scrollHeight + 'px';
  }

  let titleWidth;
  new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    if (width === titleWidth) return;
    titleWidth = width;
    resizeTitle();
  }).observe(fields.title);

  fields.title.addEventListener('input', () => {
    if (fields.title.value.includes('\n')) {
      const { selectionStart, selectionEnd } = fields.title;
      fields.title.value = fields.title.value.replaceAll('\n', ' ');
      fields.title.setSelectionRange(selectionStart, selectionEnd);
    }
    resizeTitle();
  });

  function values() {
    const values = Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value]));
    return { ...values, body: bodyEditor.value(), thumbnail: uploaded?.path || chosen || fallback };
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
    preview.hidden = !view;
    if (!view) return;
    for (const button of preview.querySelectorAll('[data-preview-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.previewMode === view));
    }
    const draft = values();
    const category = categories.find(({ id }) => id === draft.category);
    listPreview.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = view === 'all' ? '전체 글' : category?.name || '카테고리 목록';
    const previewStatus = document.createElement('p');
    previewStatus.setAttribute('role', 'status');
    listPreview.append(title, previewStatus);
    if (view === 'category' && !category) {
      previewStatus.textContent = '편집 화면에서 카테고리를 선택하세요.';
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
      if (!list.isConnected) return;
      list.remove();
      previewStatus.textContent = error.message;
    }
  }

  const listToggle = root.querySelector('[data-action="preview-list"]');
  listToggle.setAttribute('aria-expanded', 'false');
  listToggle.addEventListener('click', () => {
    const open = !selectedView;
    listToggle.setAttribute('aria-expanded', String(open));
    void renderPreview(open ? 'all' : '');
  });
  for (const button of root.querySelectorAll('[data-preview-mode]')) {
    button.addEventListener('click', () => void renderPreview(button.dataset.previewMode));
  }
  for (const field of [fields.title, fields.category, fields.summary]) {
    field.addEventListener('input', () => {
      if (selectedView) void renderPreview(selectedView);
    });
  }

  function setBusy(next) {
    busy = next;
    for (const button of [publish, deleteButton, saveDraft]) button.disabled = next || committed;
  }

  function showDraftSaved(saved) {
    clearTimeout(draftSavedTimer);
    draftSaved.textContent = saved ? '초안 저장됨' : '';
    if (saved) draftSavedTimer = setTimeout(showDraftSaved, 2500);
  }

  saveDraft.addEventListener('click', async () => {
    if (busy || committed) return;
    showDraftSaved(false);
    setBusy(true);
    try {
      const draft = { ...values(), thumbnail: chosen, fallback };
      if (uploaded) draft.upload = await imageToDraft(uploaded);
      draft.bodyImages = await Promise.all(bodyEditor.images().map(imageToDraft));
      localStorage.setItem(draftKey, JSON.stringify(draft));
      status.textContent = '';
      showDraftSaved(true);
    } catch {
      status.textContent = '이 브라우저에 초안을 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.';
    } finally {
      setBusy(false);
    }
  });

  publish.addEventListener('click', async () => {
    if (committed || busy) return;
    const valuesToSave = values();
    const title = valuesToSave.title.trim();
    const body = valuesToSave.body;
    if (!title || !valuesToSave.category || !body.trim()) {
      status.textContent = '제목, 카테고리, 본문을 입력하세요.';
      return;
    }
    setBusy(true);
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const summary = valuesToSave.summary.trim() || title;
      const data = { ...note?.data, title, summary, category: valuesToSave.category,
        published: note?.data.published || today() };
      if (note) data.updated = today();
      if (!note) {
        data.draft = false;
        data.thumbnail = valuesToSave.thumbnail;
      }
      const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
      const id = requestedId && note ? requestedId : (slug || 'note') + '-' + crypto.randomUUID().slice(0, 8);
      const changes = [{ path: noteFile(id), text: writeNote({ data, body }) }];
      if (uploaded) changes.push({ path: 'public/' + uploaded.path, file: uploaded.file });
      for (const { path, file } of bodyEditor.images()) changes.push({ path: 'public/' + path, file });
      const result = await repo.commit('docs(content): 글 ' + (note ? '수정' : '발행'), changes, [], { allowUnrelatedChanges: Boolean(note) });
      committed = true;
      if (!note) {
        try { localStorage.removeItem(draftKey); } catch { /* The commit already succeeded. */ }
      }
      showCommit(status, result, publicPath('notes/' + id.split('/').map(encodeURIComponent).join('/') + '/'));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });

  deleteButton.addEventListener('click', () => {
    if (busy || committed) return;
    deleteDialog.returnValue = '';
    deleteDialog.querySelector('h2').textContent = note ? '이 글을 삭제할까요?' : '이 초안을 삭제할까요?';
    deleteDialog.querySelector('[data-delete-detail]').textContent = note
      ? '배포가 끝나면 공개 블로그에서 이 글이 사라집니다.'
      : '이 브라우저에 저장한 초안과 현재 작성 중인 내용이 지워집니다.';
    deleteDialog.showModal();
  });
  deleteDialog.addEventListener('close', async () => {
    if (deleteDialog.returnValue !== 'delete' || busy || committed) return;
    showDraftSaved(false);
    setBusy(true);
    try {
      if (note) {
        status.textContent = 'GitHub에서 글을 삭제하는 중입니다.';
        await repo.commit('docs(content): 글 삭제', [], [noteFile(requestedId)], { allowUnrelatedChanges: true });
        committed = true;
        location.assign(publicPath('posts/'));
      } else {
        localStorage.removeItem(draftKey);
        fields.title.value = '';
        resizeTitle();
        fields.summary.value = '';
        fields.category.value = settings.get('category') ?? '';
        categoryPicker.refresh(fields.category.value);
        bodyEditor.clear();
        fallback = defaultThumbnail;
        setThumbnail('');
        void renderPreview(selectedView);
        status.textContent = '초안을 삭제했습니다.';
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });

  updateThumbnail();
  void renderPreview('');
}
