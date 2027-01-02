// Shared by the published pages and the editor.
export const paperMeta = ({ authors, venue }) => [authors, venue].filter(Boolean).join(' · ');

export function sourceLabel(url) {
  return /^https:\/\/(?:www\.)?arxiv\.org\//.test(url ?? '') ? 'arXiv에서 원문 보기' : '원문 보기';
}

// A long title keeps only the part before its colon on small covers.
export function shortTitle(title) {
  const [head] = title.split(':');
  return title.length > 62 && head.length > 8 ? head : title;
}
