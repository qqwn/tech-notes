---
title: 처음 보는 단어는 어떻게 다뤄야 할까?
summary: 드문 단어를 더 작은 조각으로 나누면 번역할 수 있다.
paper:
  title: Neural Machine Translation of Rare Words with Subword Units
  authors: Rico Sennrich, Barry Haddow, Alexandra Birch
  venue: ACL 2016
  url: https://arxiv.org/abs/1508.07909
  image: images/papers/1508.07909-first-page.webp
  license: CC BY 4.0
  licenseUrl: https://creativecommons.org/licenses/by/4.0/
published: "2027-01-02"
example: true
draft: false
---

## 무엇이 궁금했나

번역 모델은 정해진 단어 목록만 안다. 목록에 없는 단어가 나오면 어떻게 번역해야 할까?

## 어떻게 풀었나

단어를 더 작은 조각으로 나눈다. 자주 붙어 나오는 글자를 차례로 합치는 방법(BPE)으로 조각을 정하고, 드문 단어는 조각 여러 개를 이어서 표현한다.

## 남은 질문

조각을 나누는 기준이 빈도라서, 뜻이 나뉘는 자리와 다를 수 있다.
