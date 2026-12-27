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

## 6~11차 화면, 소리, 저장, 플레이 시험
- 브라우저 시험 20개, 단위 시험 71개 통과. 수치와 고친 결함은 `docs/TESTING.md`에 있다.
- 단위 시험 하나가 가끔 실패했던 것은 시험이 준 어긋남이 허용 거리를 넘을 수 있었기 때문. 시험 값을 고치고 20회 연속 통과 확인.

## 12차 앱
- Android: compileSdk 36에 맞춰 androidx 버전을 낮췄다(설치된 SDK가 36이고, 37은 라이선스 동의와 내려받기가 필요).
- 서명 키: `.tooling/keys/release.jks`, 비밀번호는 `android/keystore.properties`. 둘 다 git에서 제외. **같은 키가 있어야 앱을 업데이트할 수 있으니 따로 보관할 것.**
- iOS: 프로젝트 생성까지. Windows에서 심볼릭 링크 권한이 없어 `cap sync ios`는 Mac에서 마쳐야 한다.

## 13차 시연 자료
- `scripts/record_demo.mjs`(영상), `scripts/make_media.mjs`(스크린샷, GIF, 링크 미리보기). FFmpeg 경로는 `FFMPEG`로 준다.

## 14차 공개
- 소유자 승인 뒤 저장소, Pages, 릴리스 v1.0.0을 공개했다.
- 공개 주소에서 브라우저 시험 20개를 다시 실행해 모두 통과. 내려받은 APK의 SHA-256이 빌드한 파일과 같음을 확인.

## 15차 1.1.0: 챌린지, 상점, 추천 사진, 숨은 요소
- 직접 플레이하며 고친 것: 놓는 자리 허용 범위를 넓힘, 잘못 놓인 조각을 흔들어 알려 줌, 힌트에 이동 방향 표시, 휴대폰 결과 창에서 다음 단계 버튼이 보이게 함, 받은 순위 링크가 홈으로 열리던 문제.
- 순위는 링크로 합치는 방식이 기본. 순위 서버는 `server/`에 있고 배포하지 않았다(소유자의 Cloudflare 계정 필요). 설정은 `docs/RANKING.md`.
- 사진은 `scripts/photos.source.json` → `scripts/prepare_photos.py`. 위키미디어는 원본 대신 정해진 크기(1920px)를 받고, 기다리라는 시간을 지킨다. 사진을 바꾸면 글꼴도 다시 만든다(`scripts/make_fonts.py`가 `photos.json`의 글자를 읽음).
- 연출 화면을 찍을 때는 한 창씩 찍는다. 여러 창을 동시에 찍으면 다른 창의 연출이 섞여 찍혔다.

## 남은 일
- 순위 서버를 쓸지 결정
- 실제 Android 기기 또는 에뮬레이터 시험, Mac에서 iOS 빌드, Firefox 시험
