const stringField = (label, name, options = {}) => ({ label, name, widget: 'string', ...options });
const imageField = (label, name) => ({ label, name, widget: 'image', required: false, choose_url: false });
const dateField = (label, name, required = true) => ({
  label, name, widget: 'datetime', format: 'YYYY-MM-DD', date_format: 'YYYY-MM-DD', time_format: false, required,
});

export function cmsConfig(authUrl, local, siteBase) {
  return {
    load_config_file: false,
    locale: 'ko',
    backend: {
      ...(local
        ? { name: 'proxy', proxy_url: 'http://localhost:8081/api/v1' }
        : { name: 'github', repo: 'qqwn/tech-notes', base_url: authUrl, auth_endpoint: 'auth' }),
      branch: 'main',
      commit_messages: {
        create: 'docs(content): {{collection}} {{slug}} 추가',
        update: 'docs(content): {{collection}} {{slug}} 수정',
        delete: 'docs(content): {{collection}} {{slug}} 삭제',
        uploadMedia: 'docs(media): {{path}} 추가',
        deleteMedia: 'docs(media): {{path}} 삭제',
      },
    },
    site_url: 'https://qqwn.github.io/tech-notes/',
    display_url: siteBase + '/',
    logo_url: siteBase + '/favicon.svg',
    media_folder: 'public/images',
    public_folder: siteBase + '/images',
    slug: { encoding: 'unicode', clean_accents: true },
    collections: [
      {
        name: 'notes',
        label: '글쓰기',
        label_singular: '글',
        folder: 'src/content/notes',
        create: true,
        extension: 'md',
        format: 'frontmatter',
        preview_path: 'notes/{{slug}}/',
        summary: '{{title}}',
        sortable_fields: ['published', 'title'],
        fields: [
          stringField('제목', 'title'),
          { label: '본문', name: 'body', widget: 'wiki-markdown' },
          stringField('한 줄 요약', 'summary'),
          {
            label: '카테고리', name: 'category', widget: 'relation',
            collection: 'categories', file: 'categories', multiple: false,
            search_fields: ['categories.*.name', 'categories.*.id'],
            display_fields: ['categories.*.name'], value_field: 'categories.*.id',
          },
          dateField('작성일', 'published'),
          dateField('수정일', 'updated', false),
          imageField('썸네일', 'thumbnail'),
          {
            label: '기본 삽화', name: 'illustration', widget: 'select', required: false,
            options: [
              { label: '표', value: 'table' },
              { label: '네트워크', value: 'network' },
              { label: '터미널', value: 'terminal' },
            ],
          },
          { label: '예시 글', name: 'example', widget: 'boolean', default: false, required: false },
          {
            label: '공개 목록에서 숨기기', name: 'draft', widget: 'boolean', default: false, required: false,
            hint: '저장하면 Markdown 원본은 공개 저장소에 올라갑니다.',
          },
        ],
      },
      {
        name: 'categories',
        label: '카테고리 관리',
        label_singular: '카테고리',
        format: 'json',
        files: [{
          name: 'categories',
          label: '카테고리 목록',
          file: 'src/data/categories.json',
          editor: { preview: false },
          fields: [{
            label: '카테고리', label_singular: '카테고리', name: 'categories', widget: 'list',
            summary: '{{fields.name}}', min: 1,
            fields: [
              stringField('이름', 'name'),
              stringField('주소 ID', 'id', {
                pattern: ['^[a-z0-9]+(?:-[a-z0-9]+)*$', '영문 소문자, 숫자와 하이픈을 사용하세요.'],
                hint: '발행한 글이 있는 카테고리의 ID를 유지하세요.',
              }),
              {
                label: '아이콘', name: 'icon', widget: 'select', default: 'terminal',
                options: [
                  { label: '레이어', value: 'layers' },
                  { label: '네트워크', value: 'network' },
                  { label: '터미널', value: 'terminal' },
                ],
              },
            ],
          }],
        }],
      },
      {
        name: 'profile',
        label: '프로필 관리',
        label_singular: '프로필',
        format: 'json',
        files: [{
          name: 'profile',
          label: '공개 프로필',
          file: 'src/data/profile.json',
          preview_path: 'profile/',
          fields: [
            imageField('프로필 사진', 'avatar'),
            stringField('이름', 'name'),
            stringField('소속 · 역할', 'role', { required: false }),
            { label: '소개', name: 'bio', widget: 'text' },
            stringField('GitHub 주소', 'github', {
              pattern: ['^https://github[.]com/[^\\s]+$', 'https://github.com/으로 시작하는 주소를 입력하세요.'],
            }),
            stringField('LinkedIn 주소', 'linkedin', {
              required: false,
              pattern: ['^https://(?:www[.])?linkedin[.]com/[^\\s]+$', 'https://www.linkedin.com/으로 시작하는 주소를 입력하세요.'],
            }),
            {
              label: '활동 연대표', label_singular: '활동', name: 'activities', widget: 'list',
              required: false, summary: '{{fields.date}} · {{fields.title}}',
              fields: [
                stringField('활동 월', 'date', {
                  pattern: ['^[0-9]{4}-(0[1-9]|1[0-2])$', 'YYYY-MM 형식으로 입력하세요.'],
                }),
                stringField('활동명', 'title'),
                { label: '설명', name: 'summary', widget: 'text', required: false },
              ],
            },
          ],
        }],
      },
    ],
  };
}
