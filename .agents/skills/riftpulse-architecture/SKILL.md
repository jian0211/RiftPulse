---
name: riftpulse-architecture
description: RiftPulse의 Clean Architecture(domain/server), FSD v2.1(web), DDD-Lite, 네이밍 컨벤션, 1책임=1파일, Public API 및 DomainError 규칙. 새 파일 생성, 리팩토링, 코드 리뷰 시 반드시 활성화한다.
---

# RiftPulse Architecture & Naming Skill

## 1. 패키지 경계 (Clean Architecture + FSD v2.1)

### `packages/domain` (`@riftpulse/domain`)
- `src/entities/<domain>/`: **순수 비즈니스 공식·값 객체·불변식·`SPEC.md`**. `usecases`, `ports` 및 모든 외부 프레임워크 import **금지**. (Zod만 허용)
- `src/ports/`: 외부 시스템 계약 인터페이스 (`*Port.ts`). 구현체 작성 금지, `usecases` import 금지.
- `src/usecases/`: 앱 시나리오 조합 (**1 시나리오 = 1 파일**). `entities`와 `ports`만 참조.

### `apps/web` (`@riftpulse/web` — FSD v2.1, Steiger 강제)
- 공식 6개 레이어만 허용: `app` → `pages` → `widgets` → `features` → `entities` → `shared`.
- **Pages First (FSD v2.1)**: 기능은 먼저 `pages/`에서 시작하고, 2곳 이상에서 재사용될 때 `widgets`/`features`/`entities`로 추출.
- Live API / Static Snapshot(`build:pages`) 어댑터는 `shared/api/`에 위치.
- **UI 컴포넌트 내부에서 KPI/분석 공식을 직접 계산 금지** — 반드시 `@riftpulse/domain` 결과만 렌더링.
- 라우팅은 `react-router`의 `HashRouter` 사용 (GitHub Pages 404 방지).
- 서버 데이터 페칭·캐싱·뮤테이션은 `@tanstack/react-query` 사용.

### `apps/server` (`@riftpulse/server`)
- `src/adapters/{http,sqlite,riot,coach,snapshot}/`: 외부 입력(HTTP body, Riot JSON, Gemini JSON)은 반드시 **Zod 스키마**로 파싱한 뒤 `usecases` 호출. `any` 금지.

## 2. 파일 응집도 & 크기 상한 (1책임 = 1파일)
- **무리한 1함수=1파일 금지** → **1책임 = 1파일**:
  - `usecases/`: 1 시나리오 = 1 파일 (`diagnoseTeamKpi.ts`)
  - `entities/`: 1 응집된 도메인 개념(관련 순수 함수 3~5개) = 1 파일 (`kpiScore.ts`)
  - UI 컴포넌트: 1 주요 컴포넌트 = 1 파일 (`KpiDiagnosisPanel.tsx`)
- **파일 길이 상한**: 신규/리팩토링 파일 **최대 300~350줄**. 초과 시 책임 단위로 분리.
- **인지 복잡도**: Biome `noExcessiveCognitiveComplexity` (15 이하) 준수.

## 3. 네이밍 컨벤션 & Public API
- **폴더**: `kebab-case` (예: `kpi-diagnosis/`, `match-replay/`). 특히 `entities/` 하위 슬라이스 폴더명은 Steiger(`fsd/inconsistent-naming`) 호환을 위해 항상 **단수형 `kebab-case`**로 통일한다 (`game-flow/`, `win-pillar/`, `champion-archetype/`, `role-scorecard/`).
- **순수 TS 파일**: `camelCase.ts` (`diagnoseKpi.ts`, `matchRepositoryPort.ts`, `staticSnapshotAdapter.ts`)
- **React 컴포넌트**: `PascalCase.tsx` + 역할 접미사 (`*Page.tsx`, `*Panel.tsx`, `*Card.tsx`, `*Chart.tsx`)
- **Public API (`index.ts`)**: 각 모듈/슬라이스는 반드시 `index.ts`로 **명시적 named export**만 노출. `export *` 금지 (Biome `noReExportAll` 강제).
- **에러 표준**: `@riftpulse/domain`의 `DomainError(code, message, options)` 사용.
