# 챌린지 순위

## 지금 켜져 있는 방식: 링크
1. 챌린지를 끝내면 이름, 시간, 이동 횟수가 이 기기의 순위에 들어갑니다.
2. "순위 보내기"를 누르면 순위(최대 20명)가 담긴 링크가 만들어집니다. 사진이나 다른 정보는 들어가지 않습니다.
3. 받은 사람이 열면 두 기기의 순위가 합쳐지고, 같은 챌린지에 바로 도전할 수 있습니다. 다시 보내면 모두의 기록이 모입니다.

링크 속 기록은 형식과 말이 되는 시간인지만 검사합니다. 고친 링크를 막지는 못하므로 아는 사람끼리 쓰는 순위입니다.

## 준비된 방식: 순위 서버
`server/`에 Cloudflare Worker와 D1 데이터베이스용 코드가 있습니다. **아직 배포하지 않았습니다.** 켜려면 소유자의 Cloudflare 계정이 필요합니다.

```bash
cd server
npx wrangler login
npx wrangler d1 create piece-by-piece-rank      # 나온 번호를 wrangler.toml의 database_id에
npx wrangler d1 execute piece-by-piece-rank --remote --file schema.sql
npx wrangler secret put SECRET                  # 길고 무작위인 글자
npx wrangler deploy
```

그다음 GitHub 저장소의 Settings → Secrets and variables → Actions → Variables에 `RANK_URL`을 만들고 `https://…workers.dev` 주소를 넣은 뒤, Actions에서 "Test and publish"를 다시 실행합니다. APK에도 넣으려면 `VITE_RANK_URL=https://…workers.dev`로 빌드합니다. 이 값이 있을 때만 보안 정책에 그 주소가 추가됩니다.

### 저장하는 것
날짜, 단계, 순위에 적은 이름, 시간, 이동 횟수, 등록 시각, 그리고 기기가 만든 무작위 열쇠의 해시. 사진, 메일, 접속 주소는 저장하지 않습니다. "전체 순위에 참여"를 켠 사람의 기록만 보내고, "내 기록 지우기"로 지울 수 있으며, 60일이 지나면 자동으로 지웁니다.

### 거짓 기록 막기
- 시작할 때 서버가 시각이 담긴 서명된 표를 줍니다. 실제로 흐른 시간보다 긴 기록이나 다른 사람의 표, 이미 쓴 표는 거절합니다.
- 조각당 0.6초보다 빠르거나 이동 횟수가 너무 적은 기록은 거절합니다.
- 하루에 시작할 수 있는 횟수를 제한하고, 욕설이 든 이름은 가립니다.

게임이 브라우저에서 돌기 때문에 작정하고 속이는 것까지 완전히 막지는 못합니다.

### 이 컴퓨터에서 시험하기
```bash
node server/local.mjs 8787 http://localhost:4174
VITE_RANK_URL=http://localhost:8787 npx vite build --outDir .tooling/dist-rank --emptyOutDir
npx vite preview --outDir .tooling/dist-rank --port 4174
RANK_APP=http://localhost:4174/ npm run test:e2e -- ranking-server
```
