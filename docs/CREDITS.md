# 재료와 도구

## 그림
기본 그림 10점은 [The Metropolitan Museum of Art Open Access](https://www.metmuseum.org/about-the-met/policies-and-documents/open-access)의 CC0 이미지입니다. 촬영본의 캔버스 가장자리만 잘라내고 크기를 줄였습니다.

| 그림 | 작가 | 소장 번호 페이지 |
|---|---|---|
| Under the Wave off Kanagawa | Katsushika Hokusai | https://www.metmuseum.org/art/collection/search/45434 |
| Wheat Field with Cypresses | Vincent van Gogh | https://www.metmuseum.org/art/collection/search/436535 |
| The Harvesters | Pieter Bruegel the Elder | https://www.metmuseum.org/art/collection/search/435809 |
| The Repast of the Lion | Henri Rousseau | https://www.metmuseum.org/art/collection/search/438822 |
| Heart of the Andes | Frederic Edwin Church | https://www.metmuseum.org/art/collection/search/10481 |
| Young Woman with a Water Pitcher | Johannes Vermeer | https://www.metmuseum.org/art/collection/search/437881 |
| Irises | Vincent van Gogh | https://www.metmuseum.org/art/collection/search/436528 |
| The Unicorn Rests in a Garden | 작자 미상 | https://www.metmuseum.org/art/collection/search/467642 |
| Apples and a Pot of Primroses | Paul Cézanne | https://www.metmuseum.org/art/collection/search/435882 |
| Bouquet of Chrysanthemums | Auguste Renoir | https://www.metmuseum.org/art/collection/search/438012 |

"새벽의 열기구", "밤의 항구 마을", 로고와 아이콘은 이 저장소의 스크립트(`scripts/make_illustrations.mjs`, `scripts/make_brand.mjs`)가 그린 것입니다. 시연 영상에는 추천 사진 '바다거북의 산책'과 '데이지 밭의 아기 고양이', 챌린지 그림 '붓꽃'(빈센트 반 고흐, 1890)이 나옵니다. 사진의 출처는 `docs/PHOTOS.md`에 있습니다.

테마별 사진은 Wikimedia Commons의 CC0 사진과 NASA 사진입니다. 한 장씩의 출처는 [사진 출처](PHOTOS.md)에 있습니다. 숨은 친구 그림은 `src/ui/Critter.tsx`에 코드로 그렸습니다.

## 이펙트
입자, 완성 연출, 테이블보는 모두 `src/render/`의 셰이더가 실시간으로 그립니다. 외부 이미지나 영상을 쓰지 않습니다.

## 소리와 음악
녹음이나 외부 음원을 쓰지 않습니다. `src/audio/`의 코드가 실행할 때 직접 합성합니다.

## 글꼴
- Jua (The Jua Project Authors), SIL Open Font License 1.1
- Pretendard (Kil Hyung-jin 외), SIL Open Font License 1.1. 쓰는 글자만 추린 뒤 라이선스에 따라 이름을 "PbP Text"로 바꿨습니다.

## 라이브러리
| 이름 | 라이선스 | 쓰임 |
|---|---|---|
| React, React DOM | MIT | 메뉴와 화면 |
| earcut | ISC | 조각 모양을 삼각형으로 나누기 |
| idb | ISC | IndexedDB 저장 |
| heic-to (libheif 포함) | LGPL-3.0 | HEIC 사진 열기. 별도 파일이며 필요할 때만 불러옵니다 |
| Capacitor | MIT | Android·iOS 앱 껍데기 |

개발에는 TypeScript, Vite, Vitest, Playwright를 썼고, 영상 변환에 FFmpeg를 썼습니다(배포물에는 들어가지 않음). 함께 배포되는 것의 라이선스 전문은 [licenses.txt](../public/licenses.txt)에 있습니다.

## AI 사용
기획과 요구사항, 방향 결정은 저장소 소유자가 했고, 코드·그림·문서·시험 작성에는 Anthropic의 Claude(Claude Code)를 사용했습니다. 게임 안에는 AI 기능이 없으며 사진을 AI 서비스로 보내지도 않습니다.
