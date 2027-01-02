import {
  categoriesFile, noteFile, openRepository, profileFile, readNote, signIn, writeNote,
} from './repository.js';
import { session } from './session.js';
import { imageFromDraft, imageToDraft, publicPath, showCommit } from './presentation.js';
import { startBlocks } from './blocks.js';
import { startNoteSettings } from './note-settings.js';
import { startPaperFields } from './paper-fields.js';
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
const kind = settings.get('kind') === 'research' ? 'research' : 'notes';
const returnUrl = new URL(settings.get('from') || publicPath(), location.origin);
const returnPath = returnUrl.origin === location.origin && returnUrl.pathname.startsWith(publicPath()) &&
  !returnUrl.pathname.startsWith(publicPath('admin/')) ? returnUrl.pathname : publicPath();
const draftKey = 'tech-notes.draft.' + (kind === 'research' ? 'research' : settings.get('category') || 'new');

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
      if (mode === 'edit' && (!requestedId || !repo.paths.has(noteFile(requestedId, kind)))) {
        throw new Error('수정할 글을 찾을 수 없습니다.');
      }
      const data = JSON.parse(await repo.read(isProfile ? profileFile : categoriesFile));
      const note = mode === 'edit' ? readNote(await repo.read(noteFile(requestedId, kind))) : null;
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
  const publish = root.querySelector('[data-action="publish"]');
  const deleteButton = root.querySelector('[data-action="delete"]');
  const deleteDialog = root.querySelector('[data-delete-dialog]');
  const saveDraft = root.querySelector('[data-action="save"]');
  const status = root.querySelector('[data-status]');
  const draftSaved = root.querySelector('[data-draft-saved]');
  let draftSavedTimer;
  let committed = false;
  let busy = false;
  let initialBody = note?.body ?? '';
  let bodyImages = [];
  const settingsPanel = startNoteSettings(root.querySelector('[data-note-settings]'), {
    current: () => ({ ...values(), categories, id: note ? requestedId : undefined, published: note?.data.published || today() }),
    onError: (message) => { status.textContent = message; },
  });
  settingsPanel.load(note?.data.thumbnail);
  const originalThumbnail = settingsPanel.value();
  const paperRoot = root.querySelector('[data-paper-fields]');
  const paperPanel = kind === 'research' ? startPaperFields(paperRoot) : undefined;
  if (paperPanel) {
    paperPanel.load(note?.data);
    paperRoot.hidden = false;
    for (const part of root.querySelectorAll('[data-note-only]')) part.hidden = true;
    fields.title.placeholder = '논문을 읽고 답한 질문을 입력하세요';
    fields.summary.placeholder = '질문의 답을 한 줄로 입력하세요';
  }

  for (const { id, name } of categories) fields.category.add(new Option(name, id));
  if (note) {
    fields.title.value = note.data.title;
    fields.summary.value = note.data.summary;
    fields.category.value = note.data.category ?? '';
    saveDraft.hidden = true;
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
        if (paperPanel) paperPanel.fromDraft(draft);
        else settingsPanel.fromDraft(draft);
        status.textContent = '이 브라우저에 저장한 초안을 불러왔습니다.';
      }
    } catch {
      status.textContent = '저장한 초안을 불러오지 못했습니다.';
    }
  }

  const categoryPicker = createWidePicker(root.querySelector('[data-category-picker]'), {
    label: '공부 분야', options: Array.from(fields.category.options, ({ value, text }) => ({ key: value, label: text })),
    value: fields.category.value, compact: true,
    onChange(value) {
      fields.category.value = value;
      fields.category.dispatchEvent(new Event('input'));
    },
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
    return { ...values, body: bodyEditor.value(), ...(!paperPanel && { thumbnail: settingsPanel.value() }) };
  }

  for (const field of [fields.title, fields.category, fields.summary]) {
    field.addEventListener('input', settingsPanel.refresh);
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
      const draft = { ...values(), ...await (paperPanel ?? settingsPanel).toDraft() };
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
    if (!title || (!paperPanel && !valuesToSave.category) || !body.trim()) {
      status.textContent = paperPanel ? '제목과 본문을 입력하세요.' : '제목, 공부 분야, 본문을 입력하세요.';
      return;
    }
    const problem = paperPanel?.problem();
    if (problem) {
      status.textContent = problem;
      return;
    }
    setBusy(true);
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const summary = valuesToSave.summary.trim() || title;
      const data = { ...note?.data, title, summary, ...(!paperPanel && { category: valuesToSave.category }),
        published: note?.data.published || today() };
      if (note) data.updated = today();
      if (!note) data.draft = false;
      if (paperPanel) {
        delete data.thumbnail;
        Object.assign(data, paperPanel.value());
      } else if (!note || valuesToSave.thumbnail !== originalThumbnail) data.thumbnail = valuesToSave.thumbnail;
      const slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
      const id = requestedId && note ? requestedId : (slug || (paperPanel ? 'paper' : 'note')) + '-' + crypto.randomUUID().slice(0, 8);
      const changes = [{ path: noteFile(id, kind), text: writeNote({ data, body }) }];
      const thumbnails = paperPanel ? paperPanel.images() : [settingsPanel.image()].filter(Boolean);
      for (const { path, file } of [...thumbnails, ...bodyEditor.images()]) changes.push({ path: 'public/' + path, file });
      const result = await repo.commit('docs(content): ' + (paperPanel ? '리서치 글 ' : '글 ') + (note ? '수정' : '발행'), changes, [], { allowUnrelatedChanges: Boolean(note) });
      committed = true;
      if (!note) {
        try { localStorage.removeItem(draftKey); } catch { /* The commit already succeeded. */ }
      }
      showCommit(status, result, publicPath(kind + '/' + id.split('/').map(encodeURIComponent).join('/') + '/'));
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
        await repo.commit('docs(content): 글 삭제', [], [noteFile(requestedId, kind)], { allowUnrelatedChanges: true });
        committed = true;
        location.assign(publicPath(paperPanel ? 'research/' : 'posts/'));
      } else {
        localStorage.removeItem(draftKey);
        fields.title.value = '';
        resizeTitle();
        fields.summary.value = '';
        fields.category.value = settings.get('category') ?? '';
        categoryPicker.refresh(fields.category.value);
        bodyEditor.clear();
        settingsPanel.load();
        paperPanel?.load();
        status.textContent = '초안을 삭제했습니다.';
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });

}
