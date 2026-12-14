# KPI Diagnosis & Dual-Axis Scoring Specification (`SPEC.md`)

> **Human Gate 구역**: 본 명세서의 5단계 등급표·변별 곡선·70점 2축 판정·팀 5대 KPI 실측 공식을 변경할 때는 반드시 인간 승인(CODEOWNERS)을 거쳐야 합니다.

## 1. 목적

개인 토탈 KPI·본인 팀 기여·팀 운영 KPI 5종의 **100점 환산 및 5단계 등급(`S/A/B/C/D`)**, **단일 70점 2축 교차 판독(`classifyDualAxis70`)**, 그리고 **팀 운영 KPI 5종 승리 근거(`computeTeamKpiWinEvidence`)**를 순수 수치·Enum으로 산출한다.

- 입력 검증 실패 시 `DomainError('INVALID_INPUT', ...)`를 발생시킨다.
- **표본 제외 정책**: 경기/지표 근거가 없는 경우(`team_early_plates`에서 `goldDiff15 == null`, `team_obj_setup`에서 `objTotal === 0`, `team_kill_obj_conv`에서 `converted + misses === 0`, `team_lead_closing`에서 `15분 리드(< +500G)`도 `Throw`도 아닌 경우)를 표본(`null`)에서 제외한다.

## 2. 5단계 등급표 & 변별 곡선 (`KPI_DIAGNOSIS_POLICY`)

- **5단계 등급**: `S(>= 90)` / `A(>= 80)` / `B(>= 70)` / `C(>= 55)` / `D(< 55)` (`clampNumber(Math.round(score), 0, 100)`).
- **Guardrail 상한 (`cappedAtB`)**: `cappedAtB === true`이고 등급이 `S` 또는 `A`이면 등급을 `'B'`로 하향 제한한다.
- **정규화 변별 곡선 (`baselinePctToPoints`)**:
  - `baselinePct === null` → `0`
  - `0 <= baselinePct < 100` → `(baselinePct / 100) * 0.75 * maxPoints` (무료 바닥 없음)
  - `100 <= baselinePct` → `(0.75 + min(1, (baselinePct - 100) / 40) * 0.25) * maxPoints` (140% 달성 시 만점)
  - 결과는 `[0, maxPoints]` 범위에서 소수점 1자리로 반올림(`round1`).
- **`computeTeamScore100`**: `status !== 'missing'`인 팀 KPI 행의 `baselinePctToPoints(row.baselinePct, 20)`을 합산해 `Math.round((total / (activeCount * 20)) * 100)`으로 정규화한다. 활성 행이 0개이면 `{ totalScore: 0, grade: 'D', itemPoints: {} }`.

## 3. 단일 70점 2축 교차 판독 (`classifyDualAxis70` / `evaluateDualAxisVerdict`)

- **절대 기준선**: `DUAL_AXIS_PASS_CUTOFF = 70` (축 간 편차에 의한 숨겨진 패턴 덮어쓰기 금지).
  - `ind >= 70 && team >= 70` → `'ideal_sync'`
  - `ind >= 70 && team < 70` → `'solo_play'`
  - `ind < 70 && team >= 70` → `'over_sacrifice'`
  - `ind < 70 && team < 70` → `'both_low'`
- **편차 경고 플래그 (`evaluateDualAxisVerdict`)**: `gapDelta = ind - contrib`, `hasLargeGap = Math.abs(gapDelta) >= 15`.

## 4. 팀 운영 KPI 5종 승리 근거 (`computeTeamKpiWinEvidence`)

| KPI ID                   | 충족 조건 (`isMet`)                                                          | 표본 제외(`null`) 조건     |
| :----------------------- | :--------------------------------------------------------------------------- | :------------------------- |
| **`team_early_plates`**  | `gd15 >= 1000 && teamTurretDmg >= 22000`                                     | `goldDiff15 == null`       |
| **`team_obj_setup`**     | `objTotal > 0 && secured/objTotal >= 0.6 && gather3Plus/objTotal >= 0.55`    | `objTotal === 0`           |
| **`team_kill_obj_conv`** | `converted/(converted+misses) >= 0.65 && misses === 0` _(turret>=22k 시 +1)_ | `converted + misses === 0` |
| **`team_vspm`**          | `teamVspm >= 6.5 && cwBuyers >= 4`                                           | 없음                       |
| **`team_lead_closing`**  | `!hasThrow && win` _(단, `gd15 >= 500` 또는 `hasThrow` 경기만 평가)_         | `gd15 < 500 && !hasThrow`  |

## 5. 불변식 (Invariants)

1. `computeTeamKpiWinEvidence([])`는 항상 5개 KPI 항목을 반환하며, 모든 승률·격차는 `null`, 표본 수는 `0`이다.
2. `scoreToGradeBand`의 `score`는 항상 `0 <= score <= 100` 정수이다.
3. 입력 배열/객체를 변이(mutate)하지 않는 순수 함수이다.
