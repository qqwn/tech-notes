import { session } from './session.js';

export function bindNoteEditing() {
  const article = document.querySelector('[data-note-id]');
  const trigger = article?.querySelector('[data-note-edit]');
  if (!trigger || !session()) return;
  let opening = false;
  trigger.addEventListener('click', async (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (opening) return;
    article.closest('[data-page-entry]')?.removeAttribute('data-page-entry');
    const status = article.querySelector('[data-note-status]');
    opening = true;
    status.hidden = false;
    status.textContent = '편집 내용을 불러오는 중입니다.';
    try {
      const { editNote } = await import('./note-edit.js');
      await editNote(article, trigger);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      opening = false;
    }
  });
}
