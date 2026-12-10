# RiftPulse

5인 팀 및 개인 성장을 위한 Riot API 기반 리그 오브 레전드 정밀 분석 대시보드입니다.

## 라이브 대시보드 (GitHub Pages)

- **대시보드 바로가기**: https://jian0211.github.io/RiftPulse/
- 저장소의 `data/riftpulse.db` 데이터를 정적 스냅샷으로 빌드해 별도 서버 없이 GitHub Pages에서 바로 확인할 수 있습니다.

## Riot 전적 자동·수동 동기화 (GitHub Actions)

1. GitHub 저장소의 **Settings → Secrets and variables → Actions → New repository secret**에서 아래 시크릿을 등록합니다.
   - Name: `RIOT_API_KEY`
   - Secret: Riot Developer Portal에서 발급받은 API 키
2. **자동 동기화**: [`.github/workflows/sync-riot.yml`](.github/workflows/sync-riot.yml)이 6시간마다(한국시간 03:00, 09:00, 15:00, 21:00) 최신 자유랭크 경기를 가져와 `data/riftpulse.db`를 갱신하고 GitHub Pages를 자동 재배포합니다.
3. **수동 동기화**: 게임 직후 바로 갱신하고 싶다면 대시보드 우측 상단의 **`Riot 동기화 (Actions)`** 버튼(또는 GitHub Actions의 `Sync Riot Matches & Update Pages` → `Run workflow`)을 실행한 뒤, 약 1분 후 **`스냅샷 새로고침`** 버튼을 누르면 최신 경기가 반영됩니다.

> 참고: Riot Development API Key는 24시간마다 만료되므로 만료 시 GitHub Secrets의 `RIOT_API_KEY`를 갱신해 주세요.

## 로컬 실행

```bash
npm install --legacy-peer-deps
cp .env.example .env
# .env에 RIOT_API_KEY 설정 후 실행
npm run dev
```

## 스크립트

```bash
npm run sync:riot    # Riot API에서 최신 경기 동기화 (로컬 .env의 RIOT_API_KEY 사용)
npm run build:pages  # 정적 스냅샷 추출 + GitHub Pages용 빌드
```
