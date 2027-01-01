import { imageFromDraft, imagePath, imageToDraft, imageUrl, inputImage, publicPath, thumbnailGroupsByName } from './presentation.js';
import { defaultThumbnail, formatDate, PAGE_SIZE } from '../lib/post-list';

const defaultPaths = new Set(thumbnailGroupsByName['default-thumbnail'].map(({ id }) => imagePath(id)));

// `current` returns the note being edited with the category list, for the list preview.
export function startNoteSettings(root, { current, onError }) {
  const preview = root.querySelector('[data-display-preview]');
  const listPreview = root.querySelector('[data-list-preview]');
  const cardTemplate = root.querySelector('[data-list-card-template]');
  const thumbnail = root.querySelector('[data-thumbnail]');
  const fileInput = root.querySelector('[data-image-input]');
  const labels = new Map();
  let chosen = '';
  let fallback = defaultThumbnail;
  let uploaded;
  let uploadedUrl;
  let selectedView = '';
  let listRequest;

  const value = () => uploaded?.path || chosen || fallback;

  function updateThumbnail() {
    thumbnail.src = uploadedUrl || imageUrl(chosen || fallback);
    thumbnail.hidden = false;
    root.querySelector('[data-no-thumbnail]').hidden = true;
    root.querySelector('[data-thumbnail-label]').textContent = uploaded?.file.name || labels.get(chosen) || (chosen ? '저장된 썸네일' : '기본');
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
      labels.set(path, label);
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
    } catch (error) { onError(error.message); }
  });

  function listCard(post, categories) {
    const item = cardTemplate.content.firstElementChild.cloneNode(true);
    const card = item.querySelector('.post-card');
    const artwork = item.querySelector('.thumbnail');
    const image = artwork.querySelector('img');
    const illustration = post.thumbnail ? undefined : post.illustration;
    const thumbnailPath = post.thumbnail || defaultThumbnail;
    card.dataset.category = post.category;
    card.toggleAttribute('data-default-cover', !illustration && thumbnailPath === defaultThumbnail);
    artwork.className = 'thumbnail thumbnail--' + (post.thumbnail ? 'photo' : illustration ?? 'default');
    artwork.querySelector('.thumbnail-art').hidden = !illustration;
    image.hidden = Boolean(illustration);
    if (!illustration) image.src = imageUrl(thumbnailPath);

    item.querySelector('.post-category').textContent = categories.find(({ id }) => id === post.category)?.name || '미분류';
    item.querySelector('.post-title').textContent = post.title || '제목 없는 글';
    const summary = item.querySelector('.post-summary');
    summary.textContent = post.summary;
    summary.hidden = !post.summary || post.summary.trim() === post.title.trim();
    const date = item.querySelector('time');
    date.dateTime = post.published;
    date.textContent = formatDate(post.published) + '.';
    item.querySelector('.post-example').hidden = !post.example;
    return item;
  }

  async function renderPreview(view) {
    selectedView = view;
    preview.hidden = !view;
    if (!view) return;
    for (const button of preview.querySelectorAll('[data-preview-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.previewMode === view));
    }
    const { categories, ...draft } = current();
    const id = draft.id ?? '';
    const category = categories.find((item) => item.id === draft.category);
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
    list.className = 'post-list post-list--cards';
    list.setAttribute('role', 'list');
    listPreview.append(list);
    try {
      listRequest ??= fetch(publicPath('note-list.json')).then((response) => {
        if (!response.ok) throw new Error('공개 글 목록을 불러오지 못했습니다.');
        return response.json();
      }).catch((error) => { listRequest = undefined; throw error; });
      const posts = await listRequest;
      if (!list.isConnected) return;
      const entries = posts.filter((post) => post.id !== id && (view === 'all' || post.category === draft.category));
      const published = posts.find((post) => post.id === id);
      entries.push({ ...draft, id, thumbnail: uploadedUrl || value(), example: published?.example });
      entries.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
      const index = entries.findIndex((entry) => entry.id === id);
      const start = Math.floor(index / PAGE_SIZE) * PAGE_SIZE;
      list.append(...entries.slice(start, start + PAGE_SIZE).map((post) => listCard(post, categories)));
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

  return {
    value,
    image: () => uploaded,
    refresh: () => void renderPreview(selectedView),
    load(path = '', defaultPath = defaultThumbnail) {
      const isDefault = defaultPaths.has(path);
      fallback = isDefault ? path : defaultPath;
      setThumbnail(isDefault ? '' : path);
      void renderPreview(selectedView);
    },
    async toDraft() {
      return { thumbnail: chosen, fallback, ...(uploaded && { upload: await imageToDraft(uploaded) }) };
    },
    fromDraft(draft) {
      this.load(draft.thumbnail, draft.fallback);
      if (!draft.upload) return;
      uploaded = imageFromDraft(draft.upload);
      uploadedUrl = URL.createObjectURL(uploaded.file);
      updateThumbnail();
    },
  };
}
