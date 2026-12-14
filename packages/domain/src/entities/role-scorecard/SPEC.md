# Two-Layer Role Scorecard & Cumulative Mastery Specification (`SPEC.md`)

> **Human Gate 구역**: 본 명세서의 배점 공식·등급표·Guardrail 상한·47종 의무 임계값을 변경할 때는 반드시 인간 승인(CODEOWNERS)을 거쳐야 합니다.

## 1. 목적

개별 경기에서 한 플레이어의 역할을 **2계층 100점 스코어카드**(Layer 1 역할 기본 의무 3종 60점 + Layer 2 챔피언 아키타입 특화 의무 2종 40점)로 채점하고, 누적 경기에서 **기본 의무(전체 평균) + 주력 아키타입 특화 의무(아키타입 비혼합 평균)** 숙련도를 순수 수치·Enum으로 산출한다.

- 입력 검증 실패 시 `DomainError('INVALID_INPUT', ...)`를 발생시킨다.
- **결측치 정책**: `teamfightSurvivalRate`, `effectiveDamageRatio`가 없는 경기(`null`/`undefined`)는 가짜 기본값(`55`/`48`)으로 채우지 않고 `null`로 유지한다. 해당 의무는 표본 없음 중립(`standardLevel: 'warn'`)으로 처리하며, 상대 비교(`vsEnemy`)가 가능하면 그대로 반영하고, 누적 평균 계산에서는 `null` 경기를 제외한다.

## 2. 단일 의무 배점 공식 (`finalizeDutyResult`)

| 상대 비교 유무                          | `standardLevel` 기본점            | `vsEnemy` 가산점                  | 총점 범위  |
| :-------------------------------------- | :-------------------------------- | :-------------------------------- | :--------- |
| **상대 비교 있음 (`vsEnemy !== 'na'`)** | `pass: 12`, `warn: 7`, `fail: 3`  | `win: +8`, `even: +5`, `lose: +2` | `5 ~ 20점` |
| **상대 비교 없음 (`vsEnemy === 'na'`)** | `pass: 20`, `warn: 12`, `fail: 5` | `0`                               | `5 ~ 20점` |

- **상태(`status`) 판정**:
  - `standardMet && vsEnemy === 'lose'` → `'warn'` (`standardPassButEnemyLost = true`)
  - `standardMet && vsEnemy !== 'lose'` → `'pass'` (점수 `17` 또는 `20`)
  - `standardLevel === 'warn'` **OR** `score >= 11` → `'warn'` _(참고: `fail(3) + win(8) = 11`도 `'warn'`으로 승격)_
  - 그 외 → `'fail'` _(이론상 `fail` 의무의 최대 점수는 `fail(3) + even(5) = 8점`)_

## 3. 5단계 등급표 & Guardrail 상한 (`ROLE_SCORECARD_POLICY`)

- **5단계 등급표**: `S(90~100)` / `A(80~89)` / `B(70~79)` / `C(55~69)` / `D(0~54)`.
- **Guardrail Gate (Option A 합의)**:
  - Layer 1 기본 의무 3종 중 **`fail`이 2개 이상(`coreFailCount >= 2`)**이면 `gradeCapped = true` 발동.
  - `totalScore = Math.min(rawTotal, 79)` (최고 등급 `B` 상한; 수학적으로 `coreFailCount >= 2` 시 `rawTotal <= 8 + 8 + 20 + 40 = 76`이므로 항상 `B` 이하).
  - 4사분면(`win-pillar`)에서는 `gradeCapped === true`일 때 점수와 무관하게 `individualMet = false`로 차단한다.
- **`hasEnemyComparison`**: 상대 슬롯에 확장 지표(`cspm`, `vspm`, `dpm` 중 하나 이상)가 존재할 때만 `true`.

## 4. 47종 의무 구성 (5역할 × 3기본 + 16아키타입 × 2특화)

- **기본 의무 (15종)**:
  - `TOP`: `top_core_lane15`, `top_core_isolated`, `top_core_costly`
  - `JUG`: `jug_core_obj`, `jug_core_kp`, `jug_core_preobj`
  - `MID`: `mid_core_lane15`, `mid_core_kp`, `mid_core_preobj`
  - `ADC`: `adc_core_farm`, `adc_core_surv`, `adc_core_risk`
  - `SUP`: `sup_core_vision`, `sup_core_kp`, `sup_core_risk`
- **아키타입 특화 의무 (32종)**: 16개 `ChampionArchetypeId` × 각 2종.
  - **`mid_arch_ass_pick` 일관화**: `pickKills > 0`일 때 `pass: pickKills + soloKills >= 4`, `warn: pickKills + soloKills >= 2`; 없을 때 `pass: kills >= 6 || soloKills >= 1`, `warn: kills >= 4`.

## 5. 누적 숙련도 불변식 (`computeMemberRoleMastery`)

1. 출전 경기가 0건이면 `null`을 반환한다.
2. Layer 1(기본 의무 3종)은 해당 역할 전체 경기 평균, Layer 2(특화 의무 2종)는 해당 역할 내 **최다 출전 아키타입 경기만으로** 집계하여 이질적 아키타입 지표를 절대 혼합하지 않는다.
3. 누적 의무 상태: `avgScore >= 15 → 'pass'`, `>= 11 → 'warn'`, 그 외 `'fail'`.
4. 입력 배열/객체를 변이(mutate)하지 않는 순수 함수이다.
