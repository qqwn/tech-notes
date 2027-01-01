import { startBlocks } from './blocks.js';
import { bindCodeCopy } from './note-code.js';
import { markdown, publicPath, showCommit } from './presentation.js';
import { noteFile, openRepository, readNote, writeNote } from './repository.js';

const editors = new WeakMap();

function editable(node, label) {
  node.setAttribute('contenteditable', 'plaintext-only');
  node.setAttribute('role', 'textbox');
  node.setAttribute('aria-label', label);
}

function refreshReadingOutline(content, outline) {
  const items = [...content.querySelectorAll('h2, h3')].map((heading, index) => {
    heading.id = 'updated-heading-' + (index + 1);
    const item = document.createElement('li');
    item.classList.toggle('toc-nested', heading.tagName === 'H3');
    const link = document.createElement('a');
    link.href = '#' + heading.id;
    link.textContent = heading.textContent;
    item.append(link);
    return item;
  });
  outline.replaceChildren(...items);
}

export async function editNote(article, trigger) {
  const id = article.dataset.noteId;
  const path = noteFile(id);
  const repo = await openRepository();
  const note = readNote(await repo.read(path));
  const title = article.querySelector('.article-title');
  const summary = article.querySelector('.article-summary');
  const content = article.querySelector('[data-note-content]');
  const editor = article.querySelector('[data-note-body]');
  const source = editor.querySelector('[data-field="body"]');
  const grid = article.querySelector('.article-grid');
  const readingOutline = article.querySelector('[data-reading-outline]');
  const editingOutline = article.querySelector('[data-outline]');
  const toc = readingOutline.parentElement;
  const actions = article.querySelector('[data-note-edit-actions]');
  const status = article.querySelector('[data-note-status]');
  const save = actions.querySelector('[data-note-save]');
  const cancel = actions.querySelector('[data-note-cancel]');
  const originalTitle = title.textContent;
  const originalSummary = summary.textContent;

  function layoutToc(hasHeadings) {
    toc.hidden = !hasHeadings;
    grid.classList.toggle('article-grid--single', !hasHeadings);
  }

  title.textContent = note.data.title;
  summary.textContent = note.data.summary;
  editable(title, '글 제목');
  editable(summary, '부제목');
  trigger.hidden = content.hidden = readingOutline.hidden = true;
  actions.hidden = editor.hidden = editingOutline.hidden = false;
  status.textContent = '';
  article.classList.add('article-is-editing');

  if (!editors.has(article)) {
    source.value = note.body;
    editors.set(article, startBlocks(article, source, {
      title, onOutline: (count) => layoutToc(count > 0),
    }));
  } else {
    editors.get(article).load(note.body);
  }
  const body = editors.get(article);

  function finish(restore) {
    for (const field of [title, summary]) {
      for (const attribute of ['contenteditable', 'role', 'aria-label']) field.removeAttribute(attribute);
    }
    if (restore) {
      title.textContent = originalTitle;
      summary.textContent = originalSummary;
    }
    article.classList.remove('article-is-editing');
    actions.hidden = editor.hidden = editingOutline.hidden = true;
    trigger.hidden = content.hidden = readingOutline.hidden = false;
    layoutToc(readingOutline.children.length > 0);
    trigger.focus({ preventScroll: true });
  }

  cancel.onclick = () => { finish(true); status.hidden = true; };
  save.onclick = async () => {
    const nextTitle = title.innerText.replace(/\s*\n\s*/g, ' ').trim();
    const nextSummary = summary.innerText.replace(/\s*\n\s*/g, ' ').trim() || nextTitle;
    const nextBody = body.value();
    if (!nextTitle || !nextBody.trim()) { status.textContent = '제목과 본문을 입력하세요.'; return; }
    if (nextTitle === note.data.title && nextSummary === note.data.summary && nextBody === note.body) {
      finish(true);
      status.hidden = true;
      return;
    }
    save.disabled = cancel.disabled = true;
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const updated = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
      const text = writeNote({ data: { ...note.data, title: nextTitle, summary: nextSummary, updated }, body: nextBody });
      const commit = await repo.commit('docs(content): 글 수정', [{ path, text }], [], { allowUnrelatedChanges: true });
      title.textContent = nextTitle;
      summary.textContent = nextSummary;
      if (nextBody !== note.body || content.dataset.renderedBody !== note.body) {
        content.innerHTML = markdown.render(nextBody);
        content.dataset.renderedBody = nextBody;
        bindCodeCopy(content);
        refreshReadingOutline(content, readingOutline);
      }
      finish(false);
      showCommit(status, commit, publicPath('notes/' + id.split('/').map(encodeURIComponent).join('/') + '/'));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      save.disabled = cancel.disabled = false;
    }
  };
  title.focus({ preventScroll: true });
}
