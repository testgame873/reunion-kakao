# 다시, 우리 (가칭)

카카오톡 대화를 올리면 재회 가능성을 분석하고, 직접 뽑는 속마음 타로를 거쳐 카카오 채널 상담으로 잇는 서비스의 베타.

- `index.html` — 배포되는 베타 페이지(빌드 결과, 직접 고치지 말 것)
- `beta/src.html` — 베타 페이지 원본
- `beta/build.cjs` — `analyzer.js`와 샘플 대화를 넣어 `index.html` 생성: `node beta/build.cjs`
- `analyzer.js` — 카톡 내보내기 파서·지표·신호 (브라우저/Node 공용, 의존성 없음)
- `sample/` — 가상 인물 샘플 대화 생성기와 결과 (실존 인물 아님)
- `docs/plan.html` — 서비스 기획서
- `test.cjs` — 분석기 확인: `node test.cjs`

카톡 원문은 브라우저 안에서만 계산하며 서버로 보내지 않는다. AI 해석과 캡처 읽기는 Claude 아티팩트 안에서만 동작하고, 일반 배포본에서는 숨겨진다.
