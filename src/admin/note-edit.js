import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { markdown, publicPath, showCommit } from './presentation.js';
import { noteFile, openRepository, readNote, writeNote } from './repository.js';

const converter = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
converter.use(gfm);
converter.addRule('noteHighlight', { filter: 'mark', replacement: (text) => '==' + text + '==' });

function editable(node, label) {
  node.setAttribute('contenteditable', 'plaintext-only');
  node.setAttribute('role', 'textbox');
  node.setAttribute('aria-label', label);
  return node;
}

function markdownBlocks(body) {
  const sections = [];
  for (const token of markdown.parse(body, {})) {
    if (token.level === 0 && token.map && token.map[0] >= (sections.at(-1)?.map[1] ?? 0)) sections.push(token);
  }
  return sections;
}

function bindBody(prose, body) {
  const lines = body.replaceAll('\r\n', '\n').split('\n');
  const tokens = markdownBlocks(lines.join('\n'));
  const elements = [...prose.children];
  const matches = {
    paragraph_open: 'p', bullet_list_open: 'ul', ordered_list_open: 'ol',
    blockquote_open: 'blockquote,aside', fence: 'pre,.code-block', code_block: 'pre,.code-block',
    table_open: 'table', hr: 'hr',
  };
  const aligned = tokens.length === elements.length && tokens.every((token, index) => {
    const selector = token.type === 'heading_open' ? token.tag : matches[token.type];
    return selector && elements[index].matches(selector);
  });

  if (!aligned) {
    const source = document.createElement('textarea');
    source.className = 'article-source';
    source.setAttribute('aria-label', 'Markdown 본문');
    source.rows = Math.max(10, lines.length);
    source.value = body;
    prose.before(source);
    prose.hidden = true;
    return { read: () => source.value, finish: () => { source.remove(); prose.hidden = false; } };
  }

  const blocks = tokens.map((token, index) => {
    const element = elements[index];
    const code = element.querySelector('pre code') || (element.matches('pre') && element.querySelector('code'));
    const targets = token.type === 'hr' ? [] : code ? [code]
      : [...element.querySelectorAll('p,li,td,th')].filter((node) => !node.querySelector('p,li,td,th'));
    if (!targets.length && token.type !== 'hr') targets.push(element);
    const snapshots = targets.map((node) => ({ node, html: node.innerHTML }));
    for (const node of targets) editable(node, token.type === 'heading_open' ? '본문 소제목' : '본문');
    return { token, element, code, snapshots };
  });

  return {
    read() {
      const result = [...lines];
      for (const { token, element, code, snapshots } of [...blocks].reverse()) {
        if (snapshots.every(({ node, html }) => node.innerHTML === html)) continue;
        let value;
        if (code) {
          const codeText = code.innerText.replace(/\n$/, '');
          const fence = '`'.repeat(Math.max(3, ...[...codeText.matchAll(/`+/g)].map(([run]) => run.length + 1)));
          value = fence + token.info + '\n' + codeText + '\n' + fence;
        } else {
          value = converter.turndown(element.outerHTML);
          if (element.matches('.note-callout')) value = '> [!NOTE]\n' + value.split('\n').map((line) => '> ' + line).join('\n');
        }
        result.splice(token.map[0], token.map[1] - token.map[0], ...value.split('\n'));
      }
      return result.join('\n');
    },
    finish(restore) {
      for (const { snapshots } of blocks) {
        for (const { node, html } of snapshots) {
          node.removeAttribute('contenteditable');
          node.removeAttribute('role');
          node.removeAttribute('aria-label');
          if (restore) node.innerHTML = html;
        }
      }
    },
  };
}

export async function editNote(article, trigger) {
  const id = article.dataset.noteId;
  const repo = await openRepository();
  const note = readNote(await repo.read(noteFile(id)));
  const title = article.querySelector('.article-title');
  const summary = article.querySelector('.article-summary');
  if (note.body.trim() !== article.dataset.publishedBody.trim() ||
      title.textContent !== note.data.title || summary.textContent !== note.data.summary) {
    throw new Error('공개 글과 저장소의 본문이 다릅니다. 새 배포가 끝난 뒤 새로고침해 주세요.');
  }
  const prose = article.querySelector('.prose');
  const actions = article.querySelector('[data-note-edit-actions]');
  const status = article.querySelector('[data-note-status]');
  const save = actions.querySelector('[data-note-save]');
  const cancel = actions.querySelector('[data-note-cancel]');
  const settings = actions.querySelector('[data-note-settings]');
  const originalTitle = title.textContent;
  const originalSummary = summary.textContent;
  const body = bindBody(prose, note.body);
  settings.href = trigger.href;
  title.textContent = note.data.title;
  editable(title, '글 제목');
  editable(summary, '부제목');
  trigger.hidden = true;
  actions.hidden = false;
  status.textContent = '';
  article.classList.add('article-is-editing');

  function preventLink(event) {
    if (event.target.closest('.prose [contenteditable] a')) event.preventDefault();
  }
  article.addEventListener('click', preventLink);

  function finish(restore) {
    body.finish(restore);
    for (const field of [title, summary]) {
      for (const attribute of ['contenteditable', 'role', 'aria-label']) field.removeAttribute(attribute);
    }
    if (restore) {
      title.textContent = originalTitle;
      summary.textContent = originalSummary;
    }
    article.removeEventListener('click', preventLink);
    article.classList.remove('article-is-editing');
    actions.hidden = true;
    trigger.hidden = false;
    trigger.focus({ preventScroll: true });
  }
  cancel.onclick = () => { finish(true); status.hidden = true; };
  save.onclick = async () => {
    const nextTitle = title.innerText.replace(/\s*\n\s*/g, ' ').trim();
    const nextSummary = summary.innerText.replace(/\s*\n\s*/g, ' ').trim() || nextTitle;
    const nextBody = body.read();
    if (!nextTitle || !nextBody.trim()) { status.textContent = '제목과 본문을 입력하세요.'; return; }
    if (nextTitle === note.data.title && nextSummary === note.data.summary && nextBody === note.body) {
      finish(false);
      status.hidden = true;
      return;
    }
    save.disabled = cancel.disabled = true;
    status.textContent = 'GitHub에 저장하는 중입니다.';
    try {
      const updated = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
      const text = writeNote({ data: { ...note.data, title: nextTitle, summary: nextSummary, updated }, body: nextBody });
      const commit = await repo.commit('docs(content): 글 수정', [{ path: noteFile(id), text }]);
      title.textContent = nextTitle;
      summary.textContent = nextSummary;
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
