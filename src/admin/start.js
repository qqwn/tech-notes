import { cmsConfig } from './config';
import { WikiMarkdown, NotePreview, ProfilePreview } from './widgets.jsx';
import blogStyles from '../styles/blog.css?raw';
import previewStyles from './preview.css?raw';

export async function startCms(root, local) {
  const config = cmsConfig(root.dataset.authUrl, local, import.meta.env.BASE_URL.replace(/\/$/, ''));
  if (local) {
    try {
      const response = await fetch(config.backend.proxy_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'info' }),
      });
      if (!response.ok) throw new Error('Local CMS proxy is unavailable');
    } catch {
      root.querySelector('[role="status"]').textContent = '터미널에서 npm run cms:local을 실행한 뒤 새로고침하세요.';
      return;
    }
  }

  window.CMS_MANUAL_INIT = true;
  const { default: CMS } = await import('decap-cms-app');
  CMS.registerWidget('wiki-markdown', WikiMarkdown);
  CMS.registerPreviewStyle(blogStyles + previewStyles, { raw: true });
  CMS.registerPreviewTemplate('notes', NotePreview);
  CMS.registerPreviewTemplate('profile', ProfilePreview);
  CMS.registerEventListener({
    name: 'preSave',
    handler: ({ entry }) => {
      const ids = entry.getIn(['data', 'categories'])?.map((category) => category.get('id'));
      if (ids && ids.toSet().size !== ids.size) throw new Error('카테고리 주소 ID가 중복되었습니다.');
    },
  });
  CMS.init({ config });
}
