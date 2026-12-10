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

## 디스코드 커뮤니케이션 AI 봇 (3분 보이스 회고)

게임 중 디스코드 음성 채널에서 팀원별 콜을 무음으로 기록하고, 게임 종료 시 **보이스 대화 × Riot 매치 타임라인**을 교차 분석해 친근한 팀 메이트 코치 톤으로 3분 회고 카드를 올려줍니다.

### 1. 환경 변수 설정 (`.env`)
- `DISCORD_BOT_TOKEN`: Discord Developer Portal에서 발급한 봇 토큰 (권한: `Send Messages`, `Embed Links`, `Connect`, `Speak` + `applications.commands` / `!시작` 채팅 단축키 사용 시 Bot 설정에서 `Message Content Intent` 켜기)
- `DISCORD_GUILD_ID` *(선택)*: 팀 디스코드 서버 ID (입력 시 슬래시 명령어가 즉시 등록됨)
- `DISCORD_TEXT_CHANNEL_ID` *(선택)*: LCU 자동 녹음 완료 시 3분 회고를 올릴 기본 텍스트 채널 ID
- `DISCORD_AI_API_KEY` *(선택)*: **결제 미연결 Google AI Studio 무료 프로젝트**에서 발급한 별도 키 (미설정 시 `GEMINI_API_KEY` 사용)
- `RIOT_API_KEY`: Riot 매치 타임라인 자동 연동용

### 2. 실행 (웹 + 봇 한 번에 실행)
```bash
npm run dev   # .env에 DISCORD_BOT_TOKEN이 있으면 웹 대시보드 + 디스코드 봇 + LCU 감지가 함께 실행됩니다.
npm run bot   # 디스코드 봇만 단독 실행할 때
```

### 3. 사용 방법 (3가지 중 편한 방식 사용)
- **롤 클라이언트(LCU) 완전 자동화**: 로컬에서 롤을 켜두면 **인게임 진입 시 자동 녹음 시작 → 게임 종료 시 자동 3분 회고 포스팅** (`/auto` 또는 `!자동켜기`/`!자동끄기`로 제어). 로비/밴픽 채팅창에 `!시작`, `!종료`, `!회고`를 쳐도 바로 동작합니다.
- **디스코드 채팅 단축키**: `!시작` (`!녹음`), `!종료` (`!끝`), `!회고`, `!상태`, `!자동켜기`, `!자동끄기`
- **디스코드 슬래시 명령어**: `/rec start`, `/rec stop`, `/review`, `/auto`, `/link`, `/links`, `/status`
  - *(팀원 계정 연결은 `/link`로 혼자 대신 묶어줄 수 있고, 안 묶어도 디스코드 닉네임으로 자동 추론됩니다.)*


