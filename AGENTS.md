# RiftPulse Engineering Constitution (AGENTS.md)

RiftPulse는 **자율 AI 개발 + 전면 하드 게이트(Hard Gate)**를 목표로 하는 모노레포입니다.
모든 작업 전 반드시 관련 워크스페이스 스킬(`.agents/skills/`)을 참조하고, 작업 후 **`npm run verify`**를 100% 통과해야 합니다.

## 1. 모노레포 아키텍처 (Strangler Fig 점진 전환 중)
- `packages/domain` (`@riftpulse/domain`): **Clean Architecture 핵심** (`entities` ← `usecases`, `ports`). 외부 프레임워크(React, Express, SQLite, Discord.js) 의존성 **0%**.
- `apps/web` (`@riftpulse/web`): **FSD v2.1 프론트엔드** (`app → pages → widgets → features → entities → shared`). `HashRouter` + `TanStack Query` + `shared/api/`(Live/Static 어댑터).
- `apps/server` (`@riftpulse/server`): **Clean Architecture 백엔드 어댑터** (`adapters/{http,sqlite,riot,coach,snapshot}`).
- `src/`, `server/`: 레거시 코드 (점진적으로 `packages/*`, `apps/*`로 이주 중. 신규 기능/도메인 공식은 반드시 `packages/*`·`apps/*`에 작성).

## 2. 필수 하드 게이트 커맨드
모든 변경 후 아래 커맨드가 **에러 0건**으로 통과해야 합니다:
```bash
npm run verify
```
(`typecheck` → `biome check` → `steiger` → `dependency-cruiser` → `knip` → `vitest run`)

GitHub Pages 정적 배포에 영향을 주는 변경이라면 추가로 확인합니다:
```bash
npm run build:pages
```

## 3. 워크스페이스 스킬 (`.agents/skills/`)
- **`riftpulse-architecture`**: Clean Architecture + FSD v2.1 계층 규칙, 네이밍, 1책임=1파일, Public API(`index.ts`), `DomainError` 표준
- **`riftpulse-testing`**: TDD/BDD 테스트 작성법, 한국어 테스트 문장 규칙, AI 꼼수 방지(Anti-Cheat) 룰
- **`riftpulse-verify-gate`**: 작업 완료 검증, `SPEC.md` 공식 변경 절차, 자동 머지 vs **Human Gate(인간 승인)** 판정 기준
- **리뷰 기준표 (`docs/REVIEW.md`)**: 코드·아키텍처 리뷰 시 반드시 참조하는 살아있는 체크리스트 (기계화 가능한 발견은 린트/CI로 승격)

## 4. Human Gate (인간 승인 필수 구역 — SSOT)
Human Gate 경로의 단일 진실 공급원은 **`.github/human-gate-patterns.txt`** 및 **`.github/CODEOWNERS`**입니다.
해당 경로(도메인 공식·`SPEC.md`, 하드 게이트·패키지·CI·스킬 설정, DB·보안·스냅샷 공개 필드)를 수정하면 PR의 `auto-merge-gate`가 자동 머지를 차단하며, 반드시 변경 사유·영향·테스트 결과를 요약해 **인간 승인을 요청**합니다.
