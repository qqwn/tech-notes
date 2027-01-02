# Krj'Log

AI와 CS를 공부하며 배운 개념과 읽은 논문을 기록하는 박준혁의 기술 블로그입니다. 저장소와 주소는 `tech-notes`를 그대로 씁니다.

[블로그](https://qqwn.github.io/tech-notes/)

## 로컬 실행

Node.js 24에서 의존성을 설치하고 개발 서버를 실행합니다.

```sh
npm ci
npm run dev
```

개발 서버에서 `/tech-notes/`로 접속합니다. 배포용 정적 파일은 `npm run build`로 생성합니다.

## 웹에서 관리

[관리자 화면](https://qqwn.github.io/tech-notes/admin/)에서 기존 GitHub App으로 `qqwn` 계정에 로그인합니다. 로그인한 탭에서는 홈과 공부 분야에서 공부 글을, 리서치에서 리서치 글을 쓸 수 있습니다. 글 상세에서 글 수정을, 프로필에서 프로필 수정을 엽니다. 공부 분야 페이지의 사이드바에서 `+`와 `···`로 분야를 관리합니다.

리서치 글에 arXiv 링크를 넣으면 논문 제목과 저자를 채웁니다. 논문의 라이선스가 CC BY, CC BY-SA, CC0이면 첫 장의 윗부분을 썸네일로 만들고, 그 밖의 논문은 제목과 학회로 만든 표지를 씁니다. 학회와 연도는 직접 입력합니다.

초안은 이 브라우저에 저장됩니다. 발행과 수정은 GitHub의 `main`에 커밋되고 GitHub Pages의 배포가 끝나면 공개됩니다.

## 글과 프로필 파일

- 공부 분야는 `src/data/categories.json`에 순서대로 등록합니다.
- 공부 글은 `src/content/notes/`에 Markdown으로 추가합니다. 제목, 한 줄 요약, 공부 분야 ID와 작성일이 필요합니다. 작성일은 `"2026-11-19"`처럼 따옴표로 감쌉니다.
- 리서치 글은 `src/content/research/`에 추가합니다. 질문을 제목으로, 답을 요약으로 적고 `paper`에 논문 제목, 저자, 학회와 링크를 적습니다. 논문 첫 장 이미지를 쓸 때는 라이선스 이름과 주소도 적습니다.
- 썸네일 파일은 `public/images/`에 두고 글에 `thumbnail: images/파일명`을 지정합니다. 글 주소는 Markdown 파일 이름을 따릅니다.
- 예시 글은 `example: true`로 표시합니다. `draft: true`는 빌드에서 글을 제외합니다. 비공개 초안의 원본은 로컬에 보관합니다.
- 이름, 소개, 사진, GitHub·LinkedIn·Instagram 주소, solved.ac 아이디, 활동 연대표는 `src/data/profile.json`에서 관리합니다.

`main`에 변경이 반영되면 GitHub Actions가 빌드해 GitHub Pages에 배포합니다.

## solved.ac 티어 조회

[solved.ac Backstage](https://backstage.solved.ac/developer/apps)에서 발급한 Client ID는 GitHub Actions 변수 `SOLVED_AC_CLIENT_ID`에, Client Secret은 GitHub Actions 시크릿 `SOLVED_AC_CLIENT_SECRET`에 등록합니다. 프로필 수정 화면에서 solved.ac 아이디를 저장하면 배포할 때 티어를 조회합니다. 이후 매일 한국 시간 오전 9시 23분에 티어를 다시 확인하도록 예약합니다. 조회할 수 없는 경우 공개 프로필에는 solved.ac 링크를 표시합니다.
