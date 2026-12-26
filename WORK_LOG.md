# 작업 기록

중단되면 이 문서의 "다음 할 일"부터 이어서 진행한다.

## 개발 환경 메모
- 시스템 Node는 20이라 Capacitor 9와 Vitest를 위해 `.tooling/node`(24)를 쓴다. 시스템 설정은 바꾸지 않았다.
- JDK 21: `C:\Program Files\Android\openjdk\jdk-21.0.8`, SDK: `C:\Program Files (x86)\Android\android-sdk` (platform 36).
- C: 드라이브 여유가 약 4GB라 에뮬레이터 이미지는 프로젝트 폴더에 둘 수 없다.

## 1차 기술 검토와 렌더러 비교
같은 퍼즐(harvesters 2048×1510, 1280×800 @2x, 매 프레임 전체 다시 그리기)을 두 방식으로 측정했다.
Chrome, AMD Radeon 680M. 재현: `npx vite --port 5199` 후 `node bench/spike.mjs`.

| 조각 | CPU 감속 | Canvas 2D 스프라이트 | WebGL2 메시 |
|---:|---:|---:|---:|
| 500 | 1x | 20.1 FPS | 58.4 FPS |
| 1000 | 1x | 11.1 FPS | 59.9 FPS |
| 500 | 4x | 15.0 FPS | 60.5 FPS |
| 1000 | 4x | 7.9 FPS | 59.1 FPS |

결정: 공유 경계선으로 만든 메시에 원본 텍스처 한 장을 입히는 WebGL2 렌더러. PixiJS와 Konva는 실행해 비교하지 않았다.
스프라이트 합성은 이 게임에 필요한 이음새 없는 결합을 주지 않고, Konva는 Canvas 2D 기반이라 제외했다.

## 3·4·5차 퍼즐 생성과 정합성
- 4~2000개 모든 정수에서 조각 수가 정확히 일치. 소수처럼 행렬로 못 나누는 수는 행마다 조각이 하나 차이 나게 나눈다.
- CPU 재조립과 GPU 재조립 모두 누락 0, 중복 0, MAE 0.
- 단위 테스트 35초 → 파일 분리와 병렬 실행으로 4.9초 (71개 그대로).
