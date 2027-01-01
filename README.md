# tech-notes

AI와 CS를 공부하며 배운 내용을 기록하는 박준혁의 기술 블로그입니다.

[블로그](https://qqwn.github.io/tech-notes/)

## 로컬 실행

Node.js 24에서 의존성을 설치하고 개발 서버를 실행합니다.

```sh
npm ci
npm run dev
```

개발 서버에서 `/tech-notes/`로 접속합니다. 배포용 정적 파일은 `npm run build`로 생성합니다.

## 웹에서 관리

[관리자 화면](https://qqwn.github.io/tech-notes/admin/)에서 기존 GitHub App으로 `qqwn` 계정에 로그인합니다. 로그인한 탭에서는 홈과 목록에서 글쓰기를, 글 상세에서 글 수정을, 프로필에서 프로필 수정을 열 수 있습니다. 카테고리 사이드바에서 `+`와 `···`로 카테고리를 관리합니다.

초안은 이 브라우저에 저장됩니다. 발행과 수정은 GitHub의 `main`에 커밋되고 GitHub Pages의 배포가 끝나면 공개됩니다.

## 글과 프로필 파일

- 카테고리는 `src/data/categories.json`에 순서대로 등록합니다.
- 글은 `src/content/notes/`에 Markdown으로 추가합니다. 제목, 한 줄 요약, 카테고리 ID와 작성일이 필요합니다. 작성일은 `"2026-11-19"`처럼 따옴표로 감쌉니다.
- 썸네일 파일은 `public/images/`에 두고 글에 `thumbnail: images/파일명`을 지정합니다. 글 주소는 Markdown 파일 이름을 따릅니다.
- 예시 글은 `example: true`로 표시합니다. `draft: true`는 빌드에서 글을 제외합니다. 비공개 초안의 원본은 로컬에 보관합니다.
- 이름, 소개, 사진, GitHub·LinkedIn·Instagram 주소, solved.ac 아이디, 활동 연대표는 `src/data/profile.json`에서 관리합니다.

`main`에 변경이 반영되면 GitHub Actions가 빌드해 GitHub Pages에 배포합니다.

## solved.ac 티어 조회

[solved.ac Backstage](https://backstage.solved.ac/developer/apps)에서 발급한 Client ID는 GitHub Actions 변수 `SOLVED_AC_CLIENT_ID`에, Client Secret은 GitHub Actions 시크릿 `SOLVED_AC_CLIENT_SECRET`에 등록합니다. 프로필 수정 화면에서 solved.ac 아이디를 저장하면 배포할 때 티어를 조회합니다. 이후 매일 한국 시간 오전 9시 23분에 티어를 다시 확인하도록 예약합니다. 조회할 수 없는 경우 공개 프로필에는 solved.ac 링크를 표시합니다.
