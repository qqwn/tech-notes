---
title: "어텐션은 왜 필요한가"
summary: "입력 중 어느 부분을 참고할지 가중치로 나타내는 방법을 살펴봅니다."
category: ml
published: "2026-11-16"
thumbnail: images/thumbnails/machine-learning.webp
example: true
---

## 무엇을 참고할까

문장에 나온 단어의 의미를 이해하려면 문장 속 다른 단어를 참고할 때가 있습니다. 어텐션은 현재 위치의 표현을 계산할 때 각 입력 위치의 정보가 얼마나 반영될지 가중치로 나타냅니다.

## 쿼리, 키, 값

트랜스포머의 스케일된 내적 어텐션에서는 쿼리와 키의 내적으로 점수를 계산합니다. 내적을 키 벡터 차원의 제곱근으로 나눈 뒤 소프트맥스를 적용하면 가중치를 얻습니다. 이 가중치를 이용해 값 벡터를 가중합합니다.

## 더 읽기

- [Attention Is All You Need](https://arxiv.org/abs/1706.03762)
