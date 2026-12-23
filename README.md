# 오늘 뭐 먹지? GPS 음식점 룰렛

## 배포 (GitHub + Cloudflare Workers)
1. 네이버 개발자센터 https://developers.naver.com/ 에서 애플리케이션 등록 후 **검색 API(지역)** 사용 권한을 활성화하고 Client ID / Client Secret을 받습니다.
2. GitHub에 새 저장소를 만들고 이 폴더의 `public/index.html`, `worker.js`, `wrangler.jsonc`, `package.json`을 같은 구조로 업로드합니다.
3. Cloudflare 계정을 만들고 **Workers & Pages > Create > Worker > Import a repository**에서 해당 GitHub 저장소를 연결합니다. 빌드 명령은 `npm install`, 배포 명령은 `npx wrangler deploy`로 설정합니다. UI가 달라지면 Cloudflare 공식 Git 연동 안내를 참고하세요.
4. Worker의 Settings > Variables and Secrets에서 `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`을 **Secret**으로 각각 추가합니다. 코드나 GitHub에 키를 넣지 마세요.
5. 재배포 후 `https://<worker-name>.<subdomain>.workers.dev`로 접속해 위치 권한을 허용합니다.

## 유의사항
- GitHub Pages 단독 배포는 불가합니다. 네이버 비밀키를 숨기기 위한 서버(Worker)가 필요합니다.
- 네이버 지역 검색 API는 질의당 최대 5건이며, 완전한 반경 내 전수조사는 보장되지 않습니다.
- GPS 거리는 직선거리이며, API는 메뉴 가격을 제공하지 않아 현재는 모든 업체가 `가격 미확인`입니다. 예산 필터는 가격이 확인된 데이터에만 적용됩니다.
- 결과가 적으면 검색 반경을 넓히세요. API 사용량과 Cloudflare 요금/제한을 확인하세요.
- 현재 MVP는 검색마다 여러 API 요청을 수행합니다. 공개 서비스 확장 전에는 캐싱, 호출량 제한, 검색 품질 개선이 필요합니다.
