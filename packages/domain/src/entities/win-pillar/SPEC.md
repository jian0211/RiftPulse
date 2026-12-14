# Win Pillars & 2×2 Diagnostic Quadrant Specification (`SPEC.md`)

> **Human Gate 구역**: 본 명세서의 공식·임계값을 변경할 때는 반드시 인간 승인(CODEOWNERS)을 거쳐야 합니다.

## 1. 목적

단일 경기 및 누적 경기를 **4대 승리 기둥(`early`, `objective`, `risk`, `combat`)**으로 판정(`pass` / `warn` / `fail`)하고, 팀 실측 근거(승률 분기)와 **2×2 4사분면(팀 기둥 충족 × 개인 토탈 KPI 충족)**을 순수 수치·Enum으로 산출한다.

- 입력 검증 실패 시 경기 입력은 `DomainError('INVALID_MATCH_DATA', ...)`, 4사분면 입력은 `DomainError('INVALID_INPUT', ...)`를 발생시킨다.
- **결측치 정책**: `goldDiff15`, `objWinRate`, `objNumAdv`, `tfSurvival`, `effDmgRatio`가 없는 경기는 가짜 기본값(`0`, `50`, `45`)으로 채우지 않고 `null`로 제외한다.

## 2. 단일 경기 4대 기둥 판정 기준 (`WIN_PILLARS_POLICY`)

| 기둥 ID         | 핵심 지표                                                      | `pass` (충족)                                    | `warn` (보통)                                                        | `fail` (미달) | 결측치(`null`) 처리                                                                                  |
| :-------------- | :------------------------------------------------------------- | :----------------------------------------------- | :------------------------------------------------------------------- | :------------ | :--------------------------------------------------------------------------------------------------- |
| **`early`**     | 15분 골드차(`gd15`), 14분 전 데스(`earlyDeaths14m`, `<= 840s`) | `gd15 >= 0` **AND** `deaths <= 10`               | `gd15 >= -1000` **AND** `deaths <= 12`                               | 그 외         | `gd15 === null`이면 데스 기준으로만 판정 (`<= 10 → warn`, `<= 12 → warn`, `> 12 → fail`)             |
| **`objective`** | 확보율(`objWinRate`), 합류 인원차(`objNumAdv`)                 | `objWinRate >= 50%` **AND** `objNumAdv >= 0`     | `objWinRate >= 40%` **OR** `(objWinRate !== null && objNumAdv >= 0)` | 그 외         | `objTotal === 0`이면 `warn` (표본 없음)                                                              |
| **`risk`**      | 오브젝트 직전 데스(`preObjDeaths`), 손해 데스(`costlyDeaths`)  | `preObj <= 4` **AND** `costly <= 12`             | `preObj <= 6` **AND** `costly <= 15`                                 | 그 외         | 해당 없음 (0 이상 정수)                                                                              |
| **`combat`**    | 팀 한타 생존율(`tfSurvival`), 비서폿 유효 딜(`effDmgRatio`)    | `tfSurvival >= 58%` **AND** `effDmgRatio >= 50%` | `tfSurvival >= 50%` **OR** `effDmgRatio >= 48%`                      | 그 외         | 둘 다 `null`이면 `warn` (표본 없음). 하나만 있으면 존재하는 지표로 판정하되 `pass` 불가(최대 `warn`) |

- **총평 분기 임계값 (`early`)**: 역전승 판정 `comebackMaxGd15 = -1000` (`win && passCount < 3 && gd15 < -1000`), 역전패 판정 `throwLeadMinGd15 = 1500` (`!win && gd15 >= 1500`).

> **`game-flow`와의 임계값 통일**: `combat`의 한타 생존율 `58%`·유효 딜 `50%`는 `game-flow` Stage 5 및 평가 기준서와 100% 일치시켰으며, `early`의 `warnMinGd15(-1000)` 및 `objective`의 단일 경기 확보율(`50%/40%`)은 단일 경기 변동성을 반영한 4대 기둥 고유 기준이다.

## 3. 팀 실측 근거 (`computeTeamPillarEvidence`) & 팀 요약 (`computeTeamPillarSummary`)

- **승률 분기 조건**:
  - `early`: `gd15 !== null ? gd15 >= 0 : null`
  - `objective`: `objNumAdv !== null ? objNumAdv >= 0 : null`
  - `risk`: `preObjDeaths <= 4`
  - `combat`: `tfSurvival !== null ? tfSurvival >= 58 : null`
- **평균 집계**: `avgGd15`, `avgTfSurvival`, `avgEffDmgRatio`는 유효(`!== null`) 경기만 평균. `avgObjNumAdv` 및 `objSecureRate`는 전체 오브젝트 **풀링 가중 평균**(`sum / totalObjCount`).

## 4. 2×2 진단 4사분면 (`evaluateQuadrant` / `aggregateQuadrantDistribution`)

- **팀 축 충족 (`teamMet`)**: `teamPassCount >= 3` (4대 기둥 중 3개 이상 충족)
- **개인 축 충족 (`individualMet`)**: `!gradeCapped && playerScore >= 70` (단일 70점 기준 + Guardrail B 상한 미발동)
- **사분면 매핑**:
  - `teamMet && individualMet` → `'perfect'`
  - `!teamMet && individualMet` → `'ace_loss'`
  - `teamMet && !individualMet` → `'bus_ride'`
  - `!teamMet && !individualMet` → `'collapse'`
- **최다 사분면(`dominantQuadrantId`) 결정 규칙**: 동률 시 `DIAGNOSTIC_QUADRANT_IDS` 우선순위(`perfect → ace_loss → bus_ride → collapse`)를 따르며, 빈 목록(`totalGames === 0`)일 때 기본 폴백은 `'perfect'`이다.

## 5. 불변식 (Invariants)

1. 빈 경기 목록이면 `matchCount = 0`, 모든 비율 `0`, 모든 결측 가능 평균 `null`.
2. `passCount`는 항상 `0 <= passCount <= 4` 정수.
3. `counts.perfect + counts.ace_loss + counts.bus_ride + counts.collapse === totalGames`.
4. 입력 배열/객체를 변이(mutate)하지 않는 순수 함수이다.
