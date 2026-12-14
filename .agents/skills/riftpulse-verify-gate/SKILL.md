---
name: riftpulse-verify-gate
description: RiftPulse의 작업 완료 검증(npm run verify, build:pages), 도메인 공식(SPEC.md) 변경 절차, 위험도 기반 자동 머지 vs Human Gate 판정 런북. PR 생성, 작업 완료 보고, 자율 개발 실행 시 반드시 활성화한다.
---

# RiftPulse Verification & Human Gate Runbook Skill

## 1. 작업 완료 전 필수 실행 절차
모든 코드 변경 후 아래 순서로 검증하며, 하나라도 실패하면 스스로 수정 후 재실행한다:
1. `npm run verify` (`typecheck` + `biome check` + `steiger` + `dependency-cruiser` + `knip` + `vitest run`)
2. 배포/프론트/스냅샷 관련 변경 시 `npm run build:pages` 추가 검증

## 2. 위험도 평가 (Auto-Merge vs Human Gate)
`git diff --name-only`로 변경 파일을 확인하고 아래 표에 따라 판정한다:

### ⚠️ Human Gate 필수 (자동 머지 금지 → 인간 승인 요청)
- **단일 기준 파일**: `.github/human-gate-patterns.txt` (및 `.github/CODEOWNERS`)에 매칭되는 모든 경로
  - 예: `packages/domain/src/entities/**`, 하드 게이트·`package.json`·`tsconfig`·CI·스킬 설정, DB/보안/스냅샷 어댑터
- 요구사항이 모호하거나 테스트로 옳고 그름을 판정할 수 없는 주관적 UX 변경

### ✅ Auto-Merge 가능 (모든 하드 게이트 통과 시)
- 기존 `SPEC.md`를 유지하는 내부 리팩토링 (골든/불변식 테스트 100% 유지)
- 명확한 회귀 테스트가 동반된 버그 수정
- 기존 디자인 토큰 내 소규모 UI 개선, DTO 매핑, 테스트 픽스처 추가

## 3. 도메인 공식 변경 시 필수 보고 양식 (Human Gate)
`packages/domain/src/entities/**`를 수정할 때는 반드시 아래 3가지를 보고서에 포함한다:
1. **변경 전/후 공식 비교** (`SPEC.md` 기준)
2. **실제 매치 샘플에서의 수치 변화량** (Before vs After)
3. **추가/수정된 단위·불변식 테스트 목록**
