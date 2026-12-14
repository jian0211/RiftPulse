# Champion Archetype & Draft X-Ray Specification (`SPEC.md`)

> **Human Gate 구역**: 본 명세서의 챔피언 분류 우선순위·딜유형 판정·조합 X-Ray 공식을 변경할 때는 반드시 인간 승인(CODEOWNERS)을 거쳐야 합니다.

## 1. 목적

챔피언 이름과 포지션(`TOP`/`JUG`/`MID`/`ADC`/`SUP`)을 **16종 아키타입(`ChampionArchetypeId`)**과 **딜 유형(`AD`/`AP`/`MIXED`)**으로 정규화·분류하고, 팀 조합의 **정체성(스타일·태그·역할 카운트)**과 **정량 Draft X-Ray(6축 점수, 초/중/후반 파워 커브, 실행 난이도, 병목 코드, 상대 대비 시계 판정)**를 순수 수치·Enum으로 산출한다.

- 입력 검증 실패 시(`role`, `archetypeId`, `slots`) `DomainError('INVALID_INPUT', ...)`를 발생시킨다.
- **챔피언명 정규화**: 공백·특수문자 제거 후 **소문자 변환**(`.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()`)하여 `'LeBlanc'`/`'Leblanc'`, `'K\'Sante'`/`'ksante'`, `'Vel\'Koz'`/`'Velkoz'` 등 대소문자·기호 변형을 100% 동일 키로 처리한다. `'mundo'`/`'drmundo'` 별칭도 탱커·후반 스케일링 양쪽에 일관 반영한다.

## 2. 16종 아키타입 분류 우선순위 (`resolveChampionArchetypeId`)

| 역할      | 우선순위 검사 순서                           | 기본 폴백     |
| :-------- | :------------------------------------------- | :------------ |
| **`SUP`** | `sup_enchanter` → `sup_catcher` → `sup_mage` | `sup_tank`    |
| **`JUG`** | `jug_tank` → `jug_carry`                     | `jug_bruiser` |
| **`TOP`** | `top_tank` → `top_ranged`                    | `top_split`   |
| **`MID`** | `mid_assassin` → `mid_roam`                  | `mid_mage`    |
| **`ADC`** | `adc_utility` → `adc_lane`                   | `adc_hyper`   |

## 3. 딜 유형 판정 (`resolveChampionDamageType`)

- **검사 순서**: `MIXED_CHAMPIONS` → `AP_CHAMPIONS` → `AD_MID_CHAMPIONS` → `role === 'MID' ? 'AP' : 'AD'`
- **AD 미드 오분류 방지**: `Zed`, `Yasuo`, `Talon`, `Qiyana`, `Naafiri`, `Irelia`, `Tristana`, `Akshan`, `Pantheon`, `Jayce`, `Lucian`, `Sett`, `Renekton`, `Garen`, `Tryndamere`, `Riven`, `Rengar`, `Pyke`, `Gangplank`, `Graves`, `LeeSin`, `Viego`, `Kled`, `Camille`, `Fiora`, `Aatrox`, `Olaf`, `Sion` 등 물리 딜러가 미드 포지션으로 들어와도 `'AD'`로 정확히 판정한다.
- **역할별 딜 비중 가중치 (`CHAMPION_ARCHETYPE_POLICY.damageWeights`)**:
  - `ADC` / `MID`: `1.4`
  - `TOP` / `JUG`: `1.0`
  - `SUP` (`sup_mage`): `0.9` / 그 외 `SUP`: `0.35`
  - `MIXED` 챔피언은 AD·AP에 가중치를 50:50 분배.
- **딜 편중 판정 (`damageSkew`)**: `adShare >= 78` → `'ad_heavy'`, `apShare >= 78` → `'ap_heavy'`, 그 외 `'balanced'`.

## 4. 조합 정체성 & Draft X-Ray 공식 (`CHAMPION_ARCHETYPE_POLICY`)

- **6축 점수 & 파워 커브**: 모든 축·구간 점수는 `[20, 98]`로 클램프 (`clampNumber(Math.round(v), 20, 98)`).
- **골든 윈도우 (`goldenWindowId`)**:
  - `early - late >= 14` → `'early_snowball'`
  - `late - early >= 14` → `'late_scaling'`
  - `mid >= early && mid >= late` → `'mid_spike'`
  - 그 외 `'balanced'`
- **실행 난이도 (`executionDifficulty`)**:
  - 가산 조건: `frontlineCount <= 1` (+2), `hardEngageHits === 0` (+2), `assassinSplitHits >= 2` (+1), `early - late >= 16` (+1), `damageSkew !== 'balanced'` (+1).
  - `>= 4` → `'high'`, `>= 2` → `'medium'`, 그 외 `'low'`.

## 5. 불변식 (Invariants)

1. **빈 슬롯(`slots.length === 0`) 안전성**:
   - `analyzeCompIdentity([])`: 모든 카운트 `0`, `primaryStyleId: 'balanced'`, `tagIds: []`.
   - `analyzeDraftXRay([])`: `adShare: 0`, `apShare: 0`, `damageSkew: 'balanced'`, `goldenWindowId: 'balanced'`, `executionDifficulty: 'low'`, `bottleneckIds: []`.
2. 비어 있지 않은 조합에서 `adShare + apShare === 100`.
3. 모든 레이더 축의 `withArchetype <= 100`.
4. 입력 배열/객체를 변이(mutate)하지 않는 순수 함수이다.
