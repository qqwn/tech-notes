import { startBlocks } from './blocks.js';
import { bindCodeCopy } from './note-code.js';
import { markdown, publicPath, showCommit } from './presentation.js';
import { startNoteSettings } from './note-settings.js';
import { startPaperFields } from './paper-fields.js';
import { renderPaperCard } from './paper-view.js';
import { categoriesFile, noteFile, openRepository, readNote, writeNote } from './repository.js';

const editors = new WeakMap();
const settings = new WeakMap();
const paperPanels = new WeakMap();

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
  const kind = article.dataset.noteKind;
  const path = noteFile(id, kind);
  const repo = await openRepository();
  const [note, categories] = await Promise.all([repo.read(path).then(readNote), repo.read(categoriesFile).then(JSON.parse)]);
  const title = article.querySelector('.article-title');
  const summary = article.querySelector('.article-summary');
  const content = article.querySelector('[data-note-content]');
  const editor = article.querySelector('[data-note-body]');
  const grid = article.querySelector('.article-grid');
  const readingOutline = article.querySelector('[data-reading-outline]');
  const editingOutline = article.querySelector('[data-outline]');
  const toc = readingOutline.parentElement;
  const actions = article.querySelector('[data-note-edit-actions]');
  const status = article.querySelector('[data-note-status]');
  const save = actions.querySelector('[data-note-save]');
  const remove = actions.querySelector('[data-note-delete]');
  const deleteDialog = article.querySelector('[data-delete-dialog]');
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
    editors.set(article, startBlocks(article, note.body, {
      title, onOutline: (count) => layoutToc(count > 0),
      onImageError: (message) => { status.textContent = message; },
    }));
  } else {
    editors.get(article).load(note.body);
  }
  const body = editors.get(article);

  // A research post edits its paper where the paper card is shown. Other posts use the settings panel.
  const isResearch = kind === 'research';
  const paperCard = article.querySelector('[data-paper-card]');
  const settingsPanel = article.querySelector(isResearch ? '[data-paper-fields]' : '[data-note-settings]');
  if (isResearch && !paperPanels.has(article)) paperPanels.set(article, startPaperFields(settingsPanel));
  const paperPanel = paperPanels.get(article);
  if (!isResearch && !settings.has(article)) {
    const state = {};
    state.panel = startNoteSettings(settingsPanel, {
      current: () => state.current(), onError: (message) => { status.hidden = false; status.textContent = message; },
    });
    settings.set(article, state);
    for (const field of [title, summary]) field.addEventListener('input', state.panel.refresh);
  }
  const panel = settings.get(article)?.panel;
  if (isResearch) {
    paperPanel.load(note.data);
    paperCard.hidden = true;
  } else {
    settings.get(article).current = () => ({
      id, categories, title: title.innerText.trim(), summary: summary.innerText.trim(),
      category: note.data.category, published: note.data.published,
    });
    panel.load(note.data.thumbnail);
  }
  const extraData = () => isResearch ? paperPanel.value() : { thumbnail: panel.value() };
  const originalExtra = JSON.stringify(extraData());
  settingsPanel.hidden = false;

  function finish(restore) {
    for (const field of [title, summary]) {
      for (const attribute of ['contenteditable', 'role', 'aria-label']) field.removeAttribute(attribute);
    }
    if (restore) {
      title.textContent = originalTitle;
      summary.textContent = originalSummary;
    }
    article.classList.remove('article-is-editing');
    actions.hidden = editor.hidden = editingOutline.hidden = settingsPanel.hidden = true;
    if (isResearch) paperCard.hidden = false;
    else settingsPanel.open = false;
    trigger.hidden = content.hidden = readingOutline.hidden = false;
    layoutToc(readingOutline.children.length > 0);
    trigger.focus({ preventScroll: true });
  }

  remove.onclick = () => {
    deleteDialog.returnValue = '';
    deleteDialog.querySelector('[data-delete-detail]').textContent = '배포가 끝나면 공개 블로그에서 이 글이 사라집니다.';
    deleteDialog.showModal();
  };
  deleteDialog.onclose = async () => {
    if (deleteDialog.returnValue !== 'delete' || remove.disabled) return;
    save.disabled = remove.disabled = true;
    status.textContent = 'GitHub에서 글을 삭제하는 중입니다.';
    try {
      await repo.commit('docs(content): 글 삭제', [], [path], { allowUnrelatedChanges: true });
      location.assign(publicPath(isResearch ? 'research/' : 'posts/'));
    } catch (error) {
      status.textContent = error.message;
      save.disabled = remove.disabled = false;
    }
  };
  save.onclick = async () => {
    const nextTitle = title.innerText.replace(/\s*\n\s*/g, ' ').trim();
    const nextSummary = summary.innerText.replace(/\s*\n\s*/g, ' ').trim() || nextTitle;
    const nextBody = body.value();
    if (!nextTitle || !nextBody.trim()) { status.textContent = '제목과 본문을 입력하세요.'; return; }
    const problem = isResearch && paperPanel.problem();
    if (problem) { status.textContent = problem; return; }
    const extra = extraData();
    const extraChanged = JSON.stringify(extra) !== originalExtra;
    if (nextTitle === note.data.title && nextSummary === note.data.summary && nextBody === note.body && !extraChanged) {
      finish(true);
      status.hidden = true;
      return;
    }
    save.disabled = remove.disabled = true;
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const updated = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
      const data = { ...note.data, title: nextTitle, summary: nextSummary, updated };
      if (extraChanged) {
        if (isResearch) delete data.thumbnail;
        Object.assign(data, extra);
      }
      const text = writeNote({ data, body: nextBody });
      const thumbnails = isResearch ? paperPanel.images() : [panel.image()].filter(Boolean);
      const images = [...body.images(), ...thumbnails].map(({ path, file }) => ({ path: 'public/' + path, file }));
      const commit = await repo.commit('docs(content): ' + (isResearch ? '리서치 글 수정' : '글 수정'), [{ path, text }, ...images], [], { allowUnrelatedChanges: true });
      title.textContent = nextTitle;
      summary.textContent = nextSummary;
      if (isResearch) renderPaperCard(paperCard, extra.paper, paperPanel.previews());
      if (nextBody !== note.body || content.dataset.renderedBody !== note.body) {
        content.innerHTML = markdown.render(nextBody);
        body.previewImages(content);
        content.dataset.renderedBody = nextBody;
        bindCodeCopy(content);
        refreshReadingOutline(content, readingOutline);
      }
      finish(false);
      showCommit(status, commit, publicPath(kind + '/' + id.split('/').map(encodeURIComponent).join('/') + '/'));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      save.disabled = remove.disabled = false;
    }
  };
  title.focus({ preventScroll: true });
}
