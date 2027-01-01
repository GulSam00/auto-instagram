# 작업 규칙

- 패키지 관리자는 pnpm, 테스트는 Vitest. 변경 후 `pnpm typecheck`와 `pnpm test`를 실행한다.
- TypeScript strict. `any`를 쓰지 않고, 외부 응답은 zod로 검증한다.
- 게시물 생성(`createPost`)은 중복 게시를 막기 위해 재시도하지 않는다.
- 52주 눈금은 실행일이 아니라 게시일(한국 시간)로 계산한다.
- `src/render.ts`에서 브라우저로 넘기는 함수 안에는 이름 붙은 함수를 만들지 않는다(tsx가 넣는 보조 코드 때문에 깨진다).
- 콘텐츠 원칙: 의견과 질문만 쓴다. 연구·통계·진단·보장·성별 일반화·조종 기술은 금지. 검사 규칙을 완화할 때는 이유를 커밋에 남긴다.
- 명언은 `data/quotes.json`에 있는 것만 쓴다. 목록에는 원문을 직접 찾아 확인한 문장만 넣고, 기억으로 쓰지 않는다.
- 카드를 쓸 때는 `docs/content-guide.md`를 따른다. `data/queue.json`은 주간 작성만, `data/posts.json`은 매일 실행만 고친다.
- 키는 GitHub Secrets나 로컬 `.env`에만 둔다.
