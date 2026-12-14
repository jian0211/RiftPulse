---
name: riftpulse-testing
description: RiftPulse의 테스트 피라미드(TDD/BDD/불변식/골든), 한국어 테스트 문장 규칙, AI 꼼수 방지(Anti-Cheat) 룰. 테스트 작성, 버그 수정, 도메인 공식 구현 시 반드시 활성화한다.
---

# RiftPulse Testing Rulebook Skill

## 1. 패키지별 테스트 방식 & 배치
- **배치 통일**: 테스트 파일은 대상 파일 바로 옆에 Co-location (`diagnoseKpi.ts` ↔ `diagnoseKpi.test.ts`).
- **`packages/domain` (~65%)**: **TDD (Red → Green → Refactor)** 필수.
  1. `SPEC.md` 기준으로 실패하는 테스트 먼저 작성 (Red)
  2. 최소 구현으로 통과 (Green)
  3. 리팩토링 (Refactor)
  - 3종 세트 포함: ① 경계값 단위 테스트, ② **불변식 테스트** (`0~100`, `NaN`/`Infinity` 금지, 빈 입력 안전), ③ 실제 매치 픽스처 **골든 테스트**.
- **`apps/server` (~25%)**: Zod 입출력 계약 + SQLite `:memory:` 통합 + Riot/Gemini JSON 픽스처 파싱 + `export-snapshot` 호환성 테스트.
- **`apps/web` (~10%)**: 핵심 화면 **BDD 시나리오** (Vitest + React Testing Library).

## 2. 테스트 선별 기준 (할 것 vs 안 할 것)
- ✅ **필수**: 도메인 공식·경계값·불변식, 유스케이스, 어댑터 계약, 핵심 화면 사용자 여정, **모든 버그 수정 시 재현 회귀 테스트 1개 이상**.
- ❌ **금지**: CSS 클래스·픽셀 레이아웃·내부 `useState` 직접 검증, 단순 타입 선언이나 외부 라이브러리 동작 자체 테스트.

## 3. 문장 & 구조 규칙 (BDD)
- `describe('도메인/기능명')`
- `it('<조건(When)>이면 <기대 결과(Then)>를 반환/표시한다')` — 한국어 비즈니스 문장으로 `SPEC.md`와 1:1 매칭.
- 본문은 반드시 `// Given` → `// When` → `// Then` 3단 구조로 작성.

## 4. AI 꼼수 방지 규칙 (Anti-Cheat)
1. **수식 복제 금지**: 테스트 코드 안에서 프로덕션 계산식을 복제해 기대값을 만들지 않는다. 반드시 명세에서 확정된 **구체적 리터럴 기대값**을 사용한다.
2. **도메인 Mock 금지**: `packages/domain` 테스트에서는 `vi.mock()`을 쓰지 않는다. 순수 함수를 직접 호출하거나 Port에 `InMemoryFake`를 주입한다.
3. **테스트 훼손 금지**: 기존 테스트가 실패할 때 테스트 기대값을 임의로 완화해 통과시키지 않는다. 명세 변경이 필요하다면 작업을 멈추고 **Human Gate**로 에스컬레이션한다.
