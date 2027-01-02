import { paperMeta, shortTitle, sourceLabel } from '../lib/paper.js';

function setImage(image, url) {
  if (url) image.src = url;
  else image.removeAttribute('src');
}

export function renderPaperThumb(thumb, paper, { upload = '', page = '' } = {}) {
  thumb.dataset.kind = upload ? 'upload' : page ? 'page' : 'cover';
  setImage(thumb.querySelector('.paper-upload'), upload);
  setImage(thumb.querySelector('.paper-page'), page);
  thumb.querySelector('.paper-cover-venue').textContent = paper.venue ?? '';
  const [title, short] = thumb.querySelectorAll('.paper-cover-title');
  title.textContent = paper.title ?? '';
  short.textContent = shortTitle(paper.title ?? '');
  thumb.querySelector('.paper-cover-authors').textContent = paper.authors ?? '';
}

export function renderPaperCard(block, paper, images) {
  const card = block.querySelector('.paper-card');
  if (paper.url) card.href = paper.url;
  else card.removeAttribute('href');
  renderPaperThumb(block.querySelector('[data-paper-thumb]'), paper, images);
  block.querySelector('[data-paper-title]').textContent = paper.title;
  block.querySelector('[data-paper-meta]').textContent = paperMeta(paper);
  const link = block.querySelector('[data-paper-link]');
  link.hidden = !paper.url;
  link.querySelector('span').textContent = sourceLabel(paper.url);
  const license = block.querySelector('[data-paper-license]');
  license.hidden = Boolean(images.upload) || !paper.image;
  if (!license.hidden) {
    license.querySelector('a').href = paper.licenseUrl;
    license.querySelector('a span').textContent = paper.license;
  }
}
