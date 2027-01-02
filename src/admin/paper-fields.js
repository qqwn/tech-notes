import { imageFromDraft, imageToDraft, imageUrl, inputImage } from './presentation.js';
import { renderPaperThumb } from './paper-view.js';

const names = ['url', 'title', 'authors', 'venue'];

// Edits the paper behind a research post: its details, its source link, and its thumbnail.
export function startPaperFields(root) {
  const fields = Object.fromEntries(names.map((name) => [name, root.querySelector('[data-paper-field="' + name + '"]')]));
  const thumb = root.querySelector('[data-paper-thumb]');
  const status = root.querySelector('[data-paper-status]');
  const fileInput = root.querySelector('[data-paper-image]');
  const modes = root.querySelectorAll('[data-paper-thumb-mode]');
  let mode = 'cover';
  // Each image has the path to store, and a file and preview address when it is new.
  let page;
  let upload;
  let license = {};
  let request = 0;
  let lookedUp = '';

  const text = () => Object.fromEntries(names.map((name) => [name, fields[name].value.trim()]));
  const address = (image) => image && (image.preview || imageUrl(image.path));

  function withPreview(image) {
    return { ...image, preview: URL.createObjectURL(image.file) };
  }

  function forget(image) {
    if (image?.preview) URL.revokeObjectURL(image.preview);
  }

  function render() {
    renderPaperThumb(thumb, text(), { upload: mode === 'upload' ? address(upload) : '', page: mode === 'page' ? address(page) : '' });
    for (const button of modes) {
      button.setAttribute('aria-pressed', String(button.dataset.paperThumbMode === mode));
      if (button.dataset.paperThumbMode === 'page') button.hidden = !page;
    }
    fileInput.closest('.upload').toggleAttribute('data-selected', mode === 'upload');
  }

  function removePage() {
    forget(page);
    page = undefined;
    license = {};
    if (mode === 'page') mode = 'cover';
  }

  async function lookUp() {
    const current = ++request;
    const url = fields.url.value.trim();
    const { arxivId, firstPageImage, lookUpPaper } = await import('./arxiv.js');
    const id = arxivId(url);
    if (current !== request || id === lookedUp) return;
    lookedUp = id;
    removePage();
    render();
    if (!id) {
      status.textContent = url ? 'arXiv 링크가 아니면 제목과 저자를 직접 입력하세요.' : '';
      return;
    }
    status.textContent = '논문 정보를 가져오는 중입니다.';
    try {
      const paper = await lookUpPaper(id);
      if (current !== request) return;
      for (const name of ['url', 'title', 'authors']) fields[name].value = paper[name];
      render();
      if (!paper.license) {
        status.textContent = '첫 장 사용이 허락되지 않은 논문이라 자동 표지를 씁니다. 학회와 연도를 입력하세요.';
        return;
      }
      status.textContent = '첫 장 이미지를 만드는 중입니다.';
      const image = await firstPageImage(id);
      if (current !== request) return;
      page = withPreview(image);
      license = { license: paper.license, licenseUrl: paper.licenseUrl };
      if (mode === 'cover') mode = 'page';
      render();
      status.textContent = paper.license + ' 논문이라 첫 장을 썸네일로 씁니다. 학회와 연도를 입력하세요.';
    } catch (error) {
      if (current !== request) return;
      lookedUp = '';
      status.textContent = fields.title.value.trim()
        ? '첫 장을 가져오지 못해 자동 표지를 씁니다.'
        : error.name === 'Error' ? error.message : '논문 정보를 가져오지 못했습니다. 제목과 저자를 직접 입력하세요.';
    }
  }

  fields.url.addEventListener('change', () => void lookUp());
  fields.url.addEventListener('paste', () => setTimeout(() => void lookUp()));
  for (const name of ['title', 'authors', 'venue']) fields[name].addEventListener('input', render);
  for (const button of modes) button.addEventListener('click', () => {
    mode = button.dataset.paperThumbMode;
    render();
  });
  fileInput.addEventListener('change', async () => {
    try {
      const next = inputImage(fileInput);
      if (!next) return;
      await createImageBitmap(next.file).then((image) => image.close());
      forget(upload);
      upload = withPreview(next);
      mode = 'upload';
      status.textContent = '';
      render();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      fileInput.value = '';
    }
  });

  function load({ paper = {}, thumbnail = '' } = {}) {
    request += 1;
    forget(page);
    forget(upload);
    for (const name of names) fields[name].value = paper[name] ?? '';
    page = paper.image ? { path: paper.image } : undefined;
    license = paper.image ? { license: paper.license, licenseUrl: paper.licenseUrl } : {};
    upload = thumbnail ? { path: thumbnail } : undefined;
    mode = upload ? 'upload' : page ? 'page' : 'cover';
    lookedUp = '';
    status.textContent = '';
    void import('./arxiv.js').then(({ arxivId }) => { if (!lookedUp) lookedUp = arxivId(paper.url ?? ''); });
    render();
  }

  // Returns the front matter, with unused values left out.
  function value() {
    const paper = Object.fromEntries(Object.entries(text()).filter(([, entry]) => entry));
    if (mode === 'page' && page) Object.assign(paper, { image: page.path }, license);
    return { paper, ...(mode === 'upload' && upload && { thumbnail: upload.path }) };
  }

  function problem() {
    const { title, url } = text();
    if (!title) return '논문 제목을 입력하세요.';
    if (url && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(url)) return '논문 링크는 https://로 시작하는 주소여야 합니다.';
    return '';
  }

  load();
  return {
    load, value, problem,
    images: () => [mode === 'page' && page, mode === 'upload' && upload].filter((image) => image && image.file),
    previews: () => ({ upload: mode === 'upload' ? address(upload) : '', page: mode === 'page' ? address(page) : '' }),
    async toDraft() {
      const draft = value();
      const [image] = this.images();
      return { ...draft, ...(image && { paperImage: await imageToDraft(image) }) };
    },
    fromDraft(draft) {
      load(draft);
      if (!draft.paperImage) return;
      const image = withPreview(imageFromDraft(draft.paperImage));
      if (mode === 'upload') upload = image;
      else page = image;
      render();
    },
  };
}
