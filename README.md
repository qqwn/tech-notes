# tech-notes

AI와 CS를 공부하며 배운 내용을 기록하는 박준혁의 기술 블로그입니다.

[블로그](https://qqwn.github.io/tech-notes/) · [관리 화면](https://qqwn.github.io/tech-notes/admin/)

## 로컬 실행

Node.js 24에서 의존성을 설치하고 개발 서버를 실행합니다.

```sh
npm ci
npm run dev
```

개발 서버에서 `/tech-notes/`로 접속합니다. 배포용 정적 파일은 `npm run build`로 생성합니다.

## 관리자 접근

[관리 화면](https://qqwn.github.io/tech-notes/admin/)을 열어 `qqwn` 계정으로 GitHub에 로그인합니다. 로그인한 뒤 다음 메뉴를 사용할 수 있습니다.

- **글쓰기**에서 새 글을 추가하거나 기존 글을 엽니다. 카테고리와 썸네일을 지정하고 Markdown으로 작성합니다. 왼쪽 본문 목차에서 소제목을 누르면 해당 위치로 이동합니다. 미리보기로 확인한 뒤 발행합니다.
- **카테고리 관리**에서 목록에 카테고리를 추가하고 순서를 조정합니다. 글에서는 카테고리를 하나 선택합니다. 기존 글과 주소가 유지되도록 이미 쓰고 있는 카테고리의 ID는 그대로 둡니다.
- **프로필 관리**에서 사진, 이름, 소속, 소개, GitHub·LinkedIn 주소와 활동 연대표를 편집합니다. 미리보기에서 홈 상단, 사이드바, 상세 프로필을 전환할 수 있습니다.

발행하면 Decap CMS가 Markdown, JSON, 이미지 변경을 `main`에 커밋합니다. GitHub Actions가 해당 커밋을 빌드해 GitHub Pages에 배포합니다. 공개 저장소에는 숨긴 글의 Markdown 원본도 표시되므로 비공개 초안은 로컬에 보관합니다.

### 로컬에서 관리자 화면 열기

`npm run dev`를 켠 상태에서 다른 터미널에 `npm run cms:local`을 실행합니다. 개발 서버의 `/tech-notes/admin/`로 접속한 뒤 로컬 저장소에 로그인합니다. 이 모드에서 저장한 변경은 작업 폴더에 기록됩니다.

### 배포에서 GitHub 로그인 연결

GitHub Pages의 정적 관리자 화면은 Cloudflare Worker의 인증 팝업으로 GitHub에 연결합니다. Worker는 로그인한 계정의 GitHub ID와 GitHub App의 저장소 권한을 확인합니다. `qqwn` 계정으로 로그인하고 앱이 `tech-notes`에만 쓰기 권한을 갖도록 설정하면 관리자 화면에 토큰을 전달합니다. 아래 설정은 처음 한 번 진행합니다.

1. Cloudflare 계정에서 Workers 사용을 활성화하고 저장소 루트에서 `npx wrangler deploy --config oauth/wrangler.toml`을 실행합니다. 출력된 HTTPS Worker 주소를 복사합니다.
2. [GitHub App 등록](https://github.com/settings/apps/new)에서 개인용 앱을 만듭니다. 홈페이지 주소는 `https://qqwn.github.io/tech-notes/`, **Callback URL**은 Worker 주소 뒤에 `/callback`을 붙인 값입니다. **Webhook Active**를 끄고, **Repository permissions → Contents**를 **Read and write**로 설정합니다. 설치 가능한 계정은 **Only on this account**로 선택하고, 설치할 때 **Only select repositories → tech-notes**를 고릅니다.
3. GitHub App의 Client ID와 새 Client secret을 각각 Worker의 `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`에 등록합니다. 값을 입력하라는 프롬프트가 뜨면 붙여넣습니다.

   ```sh
   npx wrangler secret put GITHUB_CLIENT_ID --config oauth/wrangler.toml
   npx wrangler secret put GITHUB_CLIENT_SECRET --config oauth/wrangler.toml
   ```

4. [저장소의 Actions 변수 설정](https://github.com/qqwn/tech-notes/settings/variables/actions)에 `PUBLIC_CMS_AUTH_URL`을 추가합니다. 값은 Worker의 HTTPS 기본 주소입니다. [Deploy to GitHub Pages](https://github.com/qqwn/tech-notes/actions/workflows/deploy.yml)를 실행하고 관리자 주소에서 GitHub 로그인을 확인합니다. 로그인 토큰이 만료되면 다시 로그인합니다.

### 원본 파일 관리

- 카테고리 목록은 `src/data/categories.json`의 `categories` 배열에서 관리합니다.
- 글은 `src/content/notes/`에 Markdown으로 추가합니다. 제목, 한 줄 요약, 카테고리 ID와 작성일이 필요합니다. 작성일은 `YYYY-MM-DD` 형식으로 입력합니다. 글 주소는 파일 이름을 따릅니다.
- 이미지 파일은 `public/images/`에 둡니다. Markdown에서 이미지를 직접 입력할 때는 `/tech-notes/images/파일명`으로 링크합니다.
- 예시 글은 `example: true`로 표시합니다. `draft: true`인 글은 공개 사이트 빌드에서 제외됩니다.
- 이름, 소개, 사진, 소속, GitHub·LinkedIn 주소, 활동 연대표는 `src/data/profile.json`에 저장합니다.

## 커밋 메시지

커밋 제목은 `<type>(<scope>): <변경 요약>` 형식으로 작성합니다. `scope`는 바뀐 기능이나 대상에 맞추고, 변경 요약에는 무엇을 했는지 한국어 한 줄로 씁니다.

| 유형 | 사용 기준 |
| --- | --- |
| `feat` | 기능 추가 |
| `fix` | 오류 수정 |
| `docs` | README, 글, 프로필 등 문서와 콘텐츠 변경 |
| `refactor` | 동작을 유지하는 코드 정리 |
| `chore` | 의존성, 저장소 설정, 관리 작업 |

```text
feat(admin): GitHub 로그인과 콘텐츠 관리 추가
fix(site): GitHub Pages 썸네일 경로 수정
docs(content): 페이지 테이블 글 수정
docs(readme): 관리자 접근 방법 정리
chore(deploy): 배포 설정 갱신
```

관리자 화면에서 발행한 콘텐츠에는 `docs(content)`, 미디어 라이브러리에서 변경한 파일에는 `docs(media)`를 자동으로 붙입니다.
