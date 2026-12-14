# Game Flow Evaluation Specification (`SPEC.md`)

> **Human Gate 구역**: 본 명세서의 공식·가중치·임계값을 변경할 때는 반드시 인간 승인(CODEOWNERS)을 거쳐야 합니다.

## 1. 목적 및 입출력 계약

팀의 경기 흐름을 5개 단계(`early_lane`, `vision_control`, `objective_setup`, `risk_management`, `teamfight_closing`)로 평가하여 **0~100 정규화 점수**, **3단계 상태(`good` / `warn` / `weak`)**, **기준 충족/미충족 승률 분기**, **최강(`strongestStageId`)·최약(`weakestStageId`)·우선순위(`priorityStageIds`)**를 순수 수치로 산출한다.

- 입력 검증 실패 시 `DomainError('INVALID_MATCH_DATA', ...)`를 발생시킨다.
- **벤치마크 풀(`allMatches`) 정책**: `scopedMatches`로 현재 구간 지표·점수를 산출하고, 승률 분기(`split`) 및 승/패 평균 비교는 `allMatches`가 `scopedMatches` 이상일 때 `allMatches`를, 그렇지 않으면 `scopedMatches`를 사용한다. (`allMatches === scopedMatches`이면 중복 파싱하지 않는다.)

## 2. 공통 상태 · 반올림 · 결측치 정책 (SSOT)

- 모든 단계 점수는 `[0, 100]` 범위의 정수로 정규화한다 (`NaN` / `Infinity` 금지).
- **단일 점수→상태 매핑**: `score >= 70 → good`, `50 <= score <= 69 → warn`, `score < 50 → weak` (단계별 결격 조건 위반 시 `warnCap = 69` 또는 `weakCap = 49` 적용).
- **반올림 후 비교 원칙 (Display-Verdict Consistency)**: 화면에 표시되는 집계 수치(`avgGd15` 정수, `avgEarlyDeaths14m` 소수1자리, `avgTeamVspmSum` 소수2자리, `throwRatePct` 소수1자리 등)로 반올림한 값으로 점수·결격 상한·UI `met` 판정을 동일하게 수행하여 표시값과 판정이 절대 모순되지 않게 한다.
- **결측치 정책**: 원시 데이터가 없는 경기(`goldDiff15 === null`, `teamfightSurvivalRate` 미수집, 오브젝트 0건 등)는 가짜 기본값(`0`, `50`, `45`)으로 치환하지 않고 `null`로 제외한다. 유효 표본이 0건이면 해당 지표는 `null`을 반환한다.

## 3. 5단계 공식 · 임계값 · 보조 목표(`subTargets`)

### Stage 1: `early_lane` (초반 라인전, 0~14분)

- **지표**: `avgGd15` (`goldDiff15 !== null` 경기 평균, 정수), `avgEarlyDeaths14m` (`timestampSec <= 840` 경기당 평균, 소수1자리), `skirmishWinRate` (표본 없으면 `null`), `gd15LeadRate` (`goldDiff15 !== null` 중 `>= 0` 비율 %, 표본 없으면 `null`)
- **점수**:
  - 골드차 기여 (최대 55): `avgGd15 === null ? 28 : clamp(35 + avgGd15 / 100, 0, 55)`
  - 데스 억제 기여 (최대 45): `clamp(45 - max(0, avgEarlyDeaths14m - 6) * 5, 0, 45)`
  - **결격 상한**: `(avgGd15 !== null && avgGd15 < -900)` 또는 `avgEarlyDeaths14m > 12` → `49` / `(avgGd15 !== null && avgGd15 < 0)` 또는 `avgEarlyDeaths14m > 10` → `69`.
- **승률 분기**: `gd15 !== null ? (gd15 >= 0 && earlyDeaths14m <= 10) : null`
- **보조 목표(`subTargets`)**: 초반 소규모 교전 `>= 50%`, 15분 골드 우세율 `>= 55%`

### Stage 2: `vision_control` (시야 & 정보전, 전 구간)

- **지표**: `avgTeamVspmSum` (소수2자리), `visionShareRate` (4인+ 제어와드 구매 비율 %), `blindRate` (풀링 블라인드 진입률 %, 오브젝트 0건이면 `null`), `avgWardsKilled` (소수1자리)
- **점수 (100점 만점 정규화)**:
  - VSPM (최대 65): `clamp((avgTeamVspmSum / 6.5) * 55, 0, 65)` + 4인분담 (최대 20): `clamp((visionShareRate / 100) * 20, 0, 20)` + 비블라인드 (최대 15): `blindRate === null ? 10 : clamp(((100 - blindRate) / 100) * 15, 0, 15)`
  - **결격 상한**: `avgTeamVspmSum < 5.5` 또는 `(blindRate !== null && blindRate > 40)` → `49` / `avgTeamVspmSum < 6.5` 또는 `visionShareRate < 65` 또는 `(blindRate !== null && blindRate > 25)` → `69`.
- **승률 분기**: `teamVspmSum >= 6.5 && visionShare4Plus && (objTotal === 0 || (objBlindCount / objTotal) * 100 <= 25)`
- **보조 목표(`subTargets`)**: 경기당 와드 제거 `>= 14개`

### Stage 3: `objective_setup` (오브젝트 설계, 중반 운영)

- **지표 (전체 오브젝트 풀링 가중 평균 통일)**: `objSecureRate`, `gather3PlusRate`, `avgNumAdv` (`sum(allyNear - enemyNear) / totalObjCount`, 소수2자리), `cleanAftermathRate` — 오브젝트 0건이면 모두 `null`.
- **점수**:
  - `totalObjCount === 0` → `score = 50` (`warn`).
  - 표본 존재 시: `clamp(objSecureRate * 0.55, 0, 55) + clamp(gather3PlusRate * 0.25, 0, 25) + clamp((avgNumAdv + 1.5) * (20 / 3), 0, 20)`
  - **결격 상한**: `objSecureRate < 48 && gather3PlusRate < 45` → `49` / `objSecureRate < 60 || gather3PlusRate < 55 || avgNumAdv < 0` → `69`.
- **승률 분기**: `objTotal > 0 ? ((objSecured / objTotal) * 100 >= 60 && (objGather3PlusCount / objTotal) * 100 >= 55) : null`
- **보조 목표(`subTargets`)**: 후속 정리 안정률 `>= 55%`

### Stage 4: `risk_management` (리스크 관리, 던짐 방지)

- **지표**: `avgPreObjDeaths` (소수1자리), `avgIsolatedDeaths` (소수1자리), `throwRatePct` (`round1((throwCount / matchCount) * 100)`), `valueDeathRate` (총 데스 0이면 `null`)
- **점수**: `clamp(round(100 - avgPreObjDeaths * 7 - max(0, avgIsolatedDeaths - 4) * 4 - (throwRatePct / 100) * 45), 0, 100)`
- **결격 상한**: `avgPreObjDeaths > 6 || avgIsolatedDeaths > 7.5 || throwRatePct > 30` → `49` / `avgPreObjDeaths > 4 || avgIsolatedDeaths > 5.5 || throwRatePct > 15` → `69`.
- **승률 분기**: `preObjDeaths <= 4 && isolatedDeaths <= 5.5 && !hasThrow`
- **보조 목표(`subTargets`)**: 가치 데스 비율 `>= 35%`

### Stage 5: `teamfight_closing` (한타 & 마무리, 후반 교전)

- **지표**: `avgTfSurvival` (유효 경기 평균, 없으면 `null`), `avgEffDmgRatio` (비서폿 `role !== 'SUP'` 유효 경기 평균, 없으면 `null`), `avgTurretDmg` (정수), `avgMissedOpp` (소수1자리)
- **점수**:
  - 둘 다 `null`이면 `score = 50` (`warn`).
  - 표본 존재 시: `(avgTfSurvival === null ? 28 : clamp((avgTfSurvival / 75) * 55, 0, 55)) + (avgEffDmgRatio === null ? 22 : clamp((avgEffDmgRatio / 65) * 45, 0, 45)) - avgMissedOpp * 5`
  - **결격 상한**: `(avgTfSurvival !== null && avgTfSurvival < 50) && (avgEffDmgRatio !== null && avgEffDmgRatio < 46)` → `49` / `(avgTfSurvival !== null && avgTfSurvival < 58) || (avgEffDmgRatio !== null && avgEffDmgRatio < 50)` → `69`.
- **승률 분기**: `tfSurvival !== null && effDmgRatio !== null ? (tfSurvival >= 58 && effDmgRatio >= 50) : null`
- **보조 목표(`subTargets`)**: 평균 팀 포탑 딜 `>= 22,000`, 놓친 마무리 기회 `<= 0.8회`

## 4. 불변식 (Invariants)

1. `scopedMatches`가 빈 배열이면 `analyzedCount = 0`, `stages = []`, `strongestStageId = null`, `weakestStageId = null`, `priorityStageIds = []`.
2. 모든 `stage.score`는 유한 정수이며 `0 <= score <= 100`.
3. `goodCount + warnCount + weakCount === stages.length` (표본 > 0일 때 항상 `5`).
4. `strongestStageId`의 티어·점수는 `weakestStageId` 이상이며, `good > warn > weak` 티어 순서를 절대 역전하지 않는다.
5. 입력 배열과 원소를 변이(mutate)하지 않는 순수 함수이다.
