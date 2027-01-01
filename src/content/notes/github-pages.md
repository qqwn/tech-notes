---
title: .GitHub Pages로 정적 블로그 배포하기
summary: Markdown이 공개 페이지가 되기까지의 빌드와 배포 흐름을 정리합니다.
category: dev
published: "2026-11-14"
thumbnail: images/thumbnails/deployment.webp
example: true
updated: "2027-01-01"
---

## 빌드

Astro는 Markdown 파일과 페이지 템플릿을 읽어 HTML과 CSS를 생성합니다. 로컬에서 다음 명령을 실행하면 결과물이 `dist/`에 생성됩니다.

```shell
npm ci
npm run build
```

## 배포

이 저장소에서는 `main`에 변경이 들어오면 GitHub Actions가 같은 명령을 실행합니다. GitHub Pages가 완성된 파일을 프로젝트 주소에서 제공합니다. 프로젝트 주소에 맞춰 사이트의 기본 경로는 `/tech-notes`로 설정합니다.

## 더 읽기

- [Astro 문서 · GitHub Pages 배포](https://docs.astro.build/en/guides/deploy/github/)
