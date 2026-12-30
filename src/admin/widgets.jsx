import React, { useRef, useState } from 'react';
import MarkdownIt from 'markdown-it';
import { categories } from '../data/categories.json';

const markdown = new MarkdownIt({ linkify: true });
const formats = [
  { label: 'H2', description: '소제목', start: '## ', sample: '소제목' },
  { label: 'H3', description: '하위 소제목', start: '### ', sample: '하위 소제목' },
  { label: 'B', description: '굵게', start: '**', end: '**', sample: '강조' },
  { label: '</>', description: '인라인 코드', start: '`', end: '`', sample: 'code' },
];

function outline(body) {
  const lineOffsets = [0];
  for (const match of body.matchAll(/\n/g)) lineOffsets.push(match.index + 1);

  return markdown.parse(body, {}).flatMap((token, index, tokens) => {
    if (token.type !== 'heading_open' || !['h2', 'h3'].includes(token.tag)) return [];
    const content = tokens[index + 1];
    const text = content.children.map((child) => child.content).join('') || content.content;
    return [{ text, nested: token.tag === 'h3', offset: lineOffsets[token.map[0]] }];
  });
}

export function WikiMarkdown({ value = '', onChange, forID }) {
  const editor = useRef(null);
  const measure = useRef(null);
  const headings = outline(value);

  function jumpTo(offset) {
    const textarea = editor.current;
    textarea.focus();
    textarea.setSelectionRange(offset, offset);
    measure.current.style.width = textarea.clientWidth + 'px';
    measure.current.textContent = value.slice(0, offset) + '\u200b';
    textarea.scrollTop = Math.max(0, measure.current.offsetHeight - 40);
  }

  function insert({ start, end = '', sample }) {
    const textarea = editor.current;
    const from = textarea.selectionStart;
    const selected = value.slice(from, textarea.selectionEnd) || sample;
    const replacement = start + selected + end;
    const offset = from + start.length;
    textarea.setRangeText(replacement, from, textarea.selectionEnd, 'end');
    onChange(textarea.value);
    textarea.focus();
    textarea.setSelectionRange(offset, offset + selected.length);
  }

  return (
    <div className="wiki-editor">
      <nav className="wiki-outline" aria-label="본문 목차">
        <strong>본문 목차</strong>
        {headings.length ? (
          <ul>
            {headings.map(({ text, nested, offset }) => (
              <li key={offset} className={nested ? 'wiki-nested' : undefined}>
                <button type="button" onClick={() => jumpTo(offset)}>{text}</button>
              </li>
            ))}
          </ul>
        ) : <p>## 소제목을 입력하면 여기에 표시됩니다.</p>}
      </nav>
      <div className="wiki-input">
        <div className="wiki-toolbar" role="group" aria-label="Markdown 서식">
          {formats.map((format) => (
            <button key={format.label} type="button" aria-label={format.description} title={format.description}
              onClick={() => insert(format)}>{format.label}</button>
          ))}
        </div>
        <textarea id={forID} ref={editor} rows={16} spellCheck={false} placeholder="Markdown 본문을 입력하세요"
          value={value} onChange={(event) => onChange(event.target.value)} />
        <div className="wiki-measure" ref={measure} aria-hidden="true" />
      </div>
    </div>
  );
}

export function NotePreview({ entry, getAsset, fieldsMetaData }) {
  const data = entry.get('data').toJS();
  const relatedCategories = fieldsMetaData.getIn(['category', 'categories', data.category, 'categories']);
  const category = (relatedCategories?.toJS() ?? categories).find(({ id }) => id === data.category);
  return (
    <article className="admin-preview">
      <p className="breadcrumb">{category?.name ?? data.category}</p>
      <h1 className="page-title article-title">{data.title}</h1>
      <p className="article-summary">{data.summary}</p>
      {data.published && <time className="post-meta" dateTime={data.published}>{data.published}</time>}
      {data.thumbnail && <img className="preview-thumbnail" src={getAsset(data.thumbnail).toString()} alt="" />}
      <div className="prose" dangerouslySetInnerHTML={{ __html: markdown.render(data.body ?? '') }} />
    </article>
  );
}

export function ProfilePreview({ entry, getAsset }) {
  const [view, setView] = useState('hero');
  const { name, role, avatar, bio, github, linkedin, activities = [] } = entry.get('data').toJS();
  const views = [['hero', '홈 상단'], ['sidebar', '사이드바'], ['detail', '상세 프로필']];
  return (
    <div className="admin-preview">
      <nav className="profile-switcher" aria-label="공개 프로필 미리보기">
        {views.map(([id, label]) => (
          <button type="button" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        ))}
      </nav>
      <section className={'profile profile--' + view}>
        <span className="avatar" aria-hidden="true">
          {name?.slice(0, 1)}
          {avatar && <img src={getAsset(avatar).toString()} alt="" />}
        </span>
        <div>
          <h1 className="profile-name">{name}</h1>
          {role && <p className="profile-role">{role}</p>}
          {view !== 'sidebar' && <p className="profile-bio">{bio}</p>}
          <div className="profile-links">
            {github?.startsWith('https://github.com/') && <a href={github} target="_blank" rel="noreferrer">GitHub</a>}
            {/^(https:\/\/(?:www\.)?linkedin\.com\/)/.test(linkedin ?? '') && (
              <a href={linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
            )}
          </div>
        </div>
      </section>
      {view === 'detail' && !!activities.length && (
        <section className="activity">
          <h2>활동 연대표</h2>
          <ol className="timeline">
            {activities.toSorted((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).map((item, index) => (
              <li key={index}><time dateTime={item.date}>{item.date}</time>
                <div><h3>{item.title}</h3><p>{item.summary}</p></div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
