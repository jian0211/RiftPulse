# RiftPulse

고정 스쿼드(6인 로스터 · 3인+ 자유랭크)를 위한 **Riot Match-V5 정밀 분석 대시보드 · AI 감독 · 디스코드 3분 보이스 회고** 도구입니다.

- **라이브 대시보드**: https://jian0211.github.io/RiftPulse/

---

## 실행 모드별 지원 기능

| 기능 | GitHub Pages (정적) | 로컬 실행 (`npm run dev`) | 봇 단독 (`npm run bot`) |
|---|:---:|:---:|:---:|
| 대시보드 · 경기 리플레이 · 개인 성장 · 저장된 AI 리포트 조회 | ✅ | ✅ | — |
| 실시간 AI 감독 채팅 · 새 리포트/심층 복기 생성 | ❌ | ✅ | — |
| 즉시 Riot 전적 동기화 · 로스터/메모/과제 수정 | ❌ *(Actions 대체)* | ✅ | — |
| 디스코드 3분 보이스 회고 · 롤 클라이언트(LCU) 자동 녹음 | ❌ | ✅ | ✅ |

---

## 아키텍처 요약

```mermaid
flowchart LR
  subgraph Public["자동 전적 파이프라인 (GitHub Actions · 6시간 주기)"]
    Riot["Riot Match-V5 / Timeline"] -->|sync-riot| MainDB[("data/riftpulse.db")]
    MainDB -->|export-snapshot| Pages["GitHub Pages"]
  end

  subgraph Local["로컬 실행 (127.0.0.1:3000)"]
    Web["웹 대시보드 + AI 감독"] <--> MainDB
    LoL["롤 클라이언트 (LCU)"] --> Bot["Discord 봇 + 보이스 녹음"]
    Bot -->|Gemini STT| LocalDB[("data/discord-comms.local.db<br/>(로컬 전용 · Git 제외)")]
    LocalDB & MainDB --> Review["3분 보이스 회고 카드"]
  end
```

---

## 빠른 시작 (로컬 실행)

**사전 요구사항**: Node.js 22+

```bash
npm ci
cp .env.example .env
# .env에 필요한 API 키 설정 후 실행
npm run dev
```

- 기본 접속 주소는 `http://127.0.0.1:3000`입니다. (외부/LAN 노출이 필요할 때만 `.env`에 `HOST=0.0.0.0` 설정)
- `.env`에 `DISCORD_BOT_TOKEN`이 있으면 웹 대시보드, 디스코드 봇, LCU 감지가 함께 실행됩니다.

---

## 주요 스크립트

```bash
npm run dev          # 로컬 웹 대시보드 (+ DISCORD_BOT_TOKEN 설정 시 봇 동시 실행)
npm run bot          # 디스코드 보이스 봇만 단독 실행
npm run sync:riot    # Riot API에서 최신 자유랭크 경기 동기화
npm run build:pages  # 정적 스냅샷 추출(PUUID·비공개 데이터 제외) + GitHub Pages 빌드
npm run lint         # TypeScript 타입 검사
npm test             # Vitest 단위 테스트 실행
```

---

## 환경 변수 (`.env`)

| 변수명 | 용도 | 비고 |
|---|---|---|
| `RIOT_API_KEY` | Riot 전적 · 타임라인 동기화 | 개발자 키는 24시간마다 갱신 필요 |
| `GEMINI_API_KEY` | 웹 AI 감독 · 조합/심층 복기 | Google AI Studio 발급 |
| `DISCORD_BOT_TOKEN` | 디스코드 보이스 봇 | 권한: `Connect`, `Speak`, `Send Messages`, `Embed Links` |
| `DISCORD_GUILD_ID` | 허용할 팀 디스코드 서버 ID *(권장)* | 슬래시 명령어 즉시 등록 + 다중 서버 오작동 방지 |
| `DISCORD_ALLOWED_USER_IDS` | 봇 관리 허용 유저 ID 목록 *(권장)* | 쉼표 구분 (`/auto`, 타인 `/link` 관리 권한) |
| `DISCORD_AI_API_KEY` | 봇 STT · 3분 회고 전용 무료 키 *(선택)* | 미설정 시 `GEMINI_API_KEY` 폴백 |
| `DISCORD_TEXT_CHANNEL_ID` | LCU 자동 회고 기본 텍스트 채널 ID *(선택)* | 미설정 시 최근 사용 채널 자동 기억 |
| `HOST` / `ADMIN_API_TOKEN` | 로컬 바인딩 / 쓰기 API 토큰 *(선택)* | 기본 `127.0.0.1`, 토큰 설정 시 `X-Admin-Token` 요구 |

---

## 디스코드 3분 보이스 회고 사용법

게임 중 음성 채널 콜을 무음으로 기록하고, 종료 시 **보이스 대화 × Riot 매치 타임라인**을 교차 분석해 회고 카드를 올려줍니다.

- **LCU 자동화**: 롤을 켜두면 인게임 진입 시 자동 시작 → 게임 종료 시 자동 회고 (`/auto`, `!자동켜기`/`!자동끄기`). 롤 로비/밴픽 채팅의 `!시작`, `!종료`, `!회고`도 지원합니다.
- **디스코드 채팅 단축키**: `!시작`, `!종료`, `!회고`, `!상태`, `!자동켜기`, `!자동끄기` *(Bot 설정에서 `Message Content Intent` 필요)*
- **슬래시 명령어**: `/rec start`, `/rec stop`, `/review`, `/auto`, `/link`, `/links`, `/status` *(미연결 시 닉네임 자동 추론)*

---

## GitHub Actions 자동 · 수동 동기화

1. 저장소 **Settings → Secrets and variables → Actions**에 `RIOT_API_KEY` 시크릿을 등록합니다.
2. [`.github/workflows/sync-riot.yml`](.github/workflows/sync-riot.yml)이 6시간마다(KST 03:00, 09:00, 15:00, 21:00) 최신 자유랭크 경기를 수집해 `data/riftpulse.db`를 갱신하고 GitHub Pages를 재배포합니다.
3. 게임 직후 갱신하려면 대시보드의 **`Riot 동기화`** 버튼(또는 Actions → `Run workflow`) 실행 후 약 1분 뒤 **`새로고침`**을 눌러주세요.

---

## 데이터 · 프라이버시

- **공개 스냅샷 (`public/snapshot.json`)**: 빌드 시 팀원 `puuid`는 항상 제거되며, 감독실 채팅(`coach_messages`)과 경기 메모(`note`)도 기본 제외됩니다.
- **보이스 데이터 (`data/discord-comms.local.db`)**: `.gitignore`에 포함되어 로컬 PC에만 저장되며 GitHub에 올라가지 않습니다.
- **원본 음성 처리**: 로컬 파일로 저장하지 않고, 텍스트 변환(STT)을 위해 Google Gemini API로 일시 전송한 뒤 메모리에서 즉시 폐기합니다.
