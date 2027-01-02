---
title: 말로 시킨 일을 로봇이 바로 할 수 있을까?
summary: 로봇의 동작도 토큰으로 바꿔 트랜스포머로 예측한다.
paper:
  title: "RT-1: Robotics Transformer for Real-World Control at Scale"
  authors: Anthony Brohan 외 50명
  venue: RSS 2023
  url: https://arxiv.org/abs/2212.06817
published: "2027-01-01"
example: true
draft: false
---

## 무엇이 궁금했나

언어 모델은 많은 데이터로 학습하면 처음 보는 문장도 잘 다룬다. 로봇도 여러 작업을 한 모델로 배우면 처음 듣는 지시를 따를 수 있을까?

## 어떻게 풀었나

카메라 이미지와 말로 된 지시를 함께 입력하고, 팔과 바퀴의 움직임을 작은 구간으로 나누어 토큰처럼 예측한다. 문장을 이어 쓰는 방식을 로봇의 동작에 가져온 셈이다.

## 남은 질문

시연을 따라 배우는 방식이라, 시연한 사람보다 더 잘하기는 어렵다.
