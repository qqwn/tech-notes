---
title: "페이지 테이블"
summary: "가상 페이지와 물리 프레임이 어떻게 연결되는지 정리합니다."
category: os
published: "2026-11-18"
thumbnail: images/thumbnails/operating-systems.webp
example: true
---

## 왜 필요한가

프로그램은 가상 주소를 사용합니다. 페이지 테이블은 가상 주소 공간의 페이지를 실제 메모리의 프레임에 연결하고, 해당 페이지에 어떤 접근을 허용할지 나타냅니다.

## 페이지 번호와 오프셋

페이지 크기가 4 KiB라면 주소를 4096으로 나눈 몫은 가상 페이지 번호이고 나머지는 오프셋입니다. 페이지 테이블을 통해 프레임을 찾은 뒤 그 프레임의 시작 주소에 같은 오프셋을 더합니다.

```python
page, offset = divmod(0x1234, 4096)
print(page, hex(offset))  # 1 0x234
```

## 더 읽기

- [Linux 커널 문서 · Page Tables](https://docs.kernel.org/mm/page_tables.html)
