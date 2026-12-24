# 건의/신고 API 배포

1. GitHub → Settings → Developer settings → Fine-grained token 생성 (대상: Food-Roulette 저장소, 권한: Contents 및 Issues **Read and write**).
2. `cd report-api && npx wrangler deploy`
3. `npx wrangler secret put GITHUB_TOKEN` (위 토큰 입력), 선택: `npx wrangler secret put SALT` (임의 문자열)
4. 배포된 주소(`https://food-roulette-api.<계정>.workers.dev`)를 `index.html`의 `API_BASE` 에 넣고 푸시.

- 가격/폐업 신고 → `data` 브랜치의 `overrides.json` 에 자동 커밋 (main 재배포 없음)
- 기타 건의 → GitHub Issues, 라벨 `건의사항`
- 폐업: 서로 다른 IP 3곳 신고 시 목록에서 제외 / 가격: 이용자 입력값 중간값으로 등급 결정
