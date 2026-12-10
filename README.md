# RiftPulse

5인 팀 및 개인 성장을 위한 Riot API + Gemini AI 기반 리그 오브 레전드 정밀 분석 대시보드입니다.

## 라이브 미리보기 (GitHub Pages)

- **대시보드 바로가기**: https://jian0211.github.io/RiftPulse/
- 별도 서버 배포 없이 저장소의 `data/riftpulse.db` 데이터를 정적 스냅샷으로 빌드해 GitHub Pages에서 바로 탐색할 수 있습니다.
- *읽기 전용 미리보기 모드*이므로 Riot 전적 동기화, AI 감독실 새 질문/리포트 생성, 메모/액션 수정 등 API 키나 백엔드가 필요한 기능은 로컬 실행 시에만 동작합니다.

## 로컬 실행

```bash
npm install --legacy-peer-deps
cp .env.example .env
# .env에 RIOT_API_KEY, GEMINI_API_KEY 설정 후 실행
npm run dev
```

## GitHub Pages 정적 빌드 테스트

```bash
npm run build:pages
npm run preview
```
