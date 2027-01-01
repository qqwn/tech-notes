import MarkdownIt from 'markdown-it';
import { installNoteColors } from './note-colors.js';
import thumbnailGroups from '../data/thumbnails.json';

export const markdown = new MarkdownIt({ linkify: true });
installNoteColors(markdown);
markdown.inline.ruler.before('emphasis', 'highlight', (state, silent) => {
  const start = state.pos;
  if (!state.src.startsWith('==', start)) return false;
  const end = state.src.indexOf('==', start + 2);
  const content = state.src.slice(start + 2, end);
  if (end < 0 || end + 2 > state.posMax || !content.trim() || content.includes('\n')) return false;
  if (!silent) {
    state.push('mark_open', 'mark', 1);
    state.md.inline.parse(content, state.md, state.env, state.tokens);
    state.push('mark_close', 'mark', -1);
  }
  state.pos = end + 2;
  return true;
});
export const defaultThumbnail = 'images/thumbnails/default-quiet-note.webp';
export const thumbnailGroupsByName = thumbnailGroups;
export const imagePath = (id) => 'images/thumbnails/' + id + '.webp';
export const publicPath = (path = '') => import.meta.env.BASE_URL.replace(/\/$/, '') + '/' + path;

export function inputImage(input) {
  return prepareImage(input.files?.[0]);
}

export function prepareImage(file) {
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
    'image/gif': 'gif', 'image/avif': 'avif' };
  if (!file) return null;
  const extension = extensions[file.type];
  if (!extension || file.size > 2 * 1024 * 1024) throw new Error('2 MB 이하의 JPG, PNG, WebP, GIF, AVIF 이미지를 선택하세요.');
  return { file, path: 'images/uploads/' + crypto.randomUUID() + '.' + extension };
}

export async function imageToDraft({ path, file }) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return { path, name: file.name, type: file.type, base64: dataUrl.split(',')[1] };
}

export function imageFromDraft({ path, name, type, base64 }) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return { path, file: new File([bytes], name, { type }) };
}

export function imageUrl(path) {
  if (path?.startsWith('https://') || path?.startsWith('blob:')) return path;
  if (path?.startsWith(publicPath())) return path;
  return publicPath(path?.replace(/^\/+/, '') || defaultThumbnail);
}

export function showCommit(status, commit, path, message = '저장했습니다.') {
  const link = document.createElement('a');
  link.href = commit.url;
  link.textContent = '커밋 보기';
  const page = document.createElement('a');
  page.href = path;
  page.textContent = '공개 페이지 열기';
  status.replaceChildren(message + ' GitHub Pages 배포가 끝나면 반영됩니다. ', link, ' · ', page);
}
