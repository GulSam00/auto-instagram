# auto-instagram

'불편한 자기계발 심리' 글자 카드를 매일 만들어 Buffer로 인스타그램에 예약합니다.

문장 생성 → 자동 검사 → 카드 제작 → Buffer 업로드 → 저녁 8시 예약 → 성과 저장

카드 아래의 52칸은 **게시일** 기준으로 올해 지나간 주만큼 채워집니다.

## 시작하기

1. 인스타그램 계정을 프로페셔널 계정으로 바꾸고 Buffer에 연결합니다.
2. Buffer의 **Settings > API**에서 키를 만듭니다. 권한에 `assets:write`와 게시물 읽기·쓰기, 성과 읽기를 포함합니다.
3. 채널 ID를 찾습니다. `.env.example`을 `.env`로 복사해 `BUFFER_API_KEY`를 넣고 실행합니다.

   ```bash
   pnpm install
   node --env-file=.env --import tsx src/channels.ts
   ```

4. GitHub 저장소의 **Settings > Secrets and variables > Actions > Secrets**에 등록합니다. 키를 코드나 채팅에 붙여 넣지 마세요.

   | 이름 | 값 |
   |---|---|
   | `ANTHROPIC_API_KEY` | Claude Console에서 만든 키 |
   | `BUFFER_API_KEY` | 2번에서 만든 키 |
   | `BUFFER_CHANNEL_ID` | 3번에서 찾은 인스타그램 채널 ID |

5. **Actions > Daily post > Run workflow**를 `draft`로 실행합니다. Buffer의 임시 저장함에서 카드와 본문을 확인합니다.
6. 문제가 없으면 같은 화면의 **Variables** 탭에 `POST_MODE`를 `publish`로 추가합니다. 이때부터 매일 자동으로 게시됩니다.

## 멈추는 방법

- **카드 하나:** Buffer에서 저녁 8시 전에 삭제합니다. 그날은 다시 만들지 않습니다.
- **전체:** 저장소 변수 `POST_MODE`를 지웁니다. 이미 예약된 카드는 Buffer에서 따로 지워야 합니다.
- **새 카드 만들기:** Buffer에서 채널의 대기열을 일시 정지하면 새 카드를 만들지 않고 실패로 알립니다.

매일 결과는 이 저장소의 '게시 알림' 이슈에 댓글로 남습니다.

## 로컬에서 확인하기

Node.js 22.12 이상, Chrome, Noto Sans CJK KR 글꼴이 필요합니다.

```bash
pnpm preview              # 키 없이 카드 디자인 보기 (out 폴더)
pnpm preview 2027-07-01   # 그날의 52주 눈금으로 보기
pnpm test
```

## 구조

| 파일 | 하는 일 |
|---|---|
| `src/config.ts` | 채널 이름, 게시 시각, 모델 |
| `src/generate.ts` | Claude가 문장을 쓰고, 다른 요청으로 한 번 더 검수 |
| `src/check.ts` | 금지 표현·길이·중복 검사 |
| `src/calendar.ts` | 한국 시간과 52주 계산 |
| `src/template.ts`, `src/render.ts` | 카드 디자인과 JPEG 저장 |
| `src/buffer.ts` | Buffer API |
| `src/pipeline.ts` | 전체 순서와 중복 예약 방지 |
| `data/posts.json` | 게시 기록과 성과 |

## 알아둘 한계

- 자동 검사는 금지어와 AI 검수에 의존하므로 문제를 모두 잡지는 못합니다. 매일 알림을 확인하세요.
- Buffer의 성과는 하루에 한 번쯤 갱신되고, 게시 30일 뒤에는 멈춥니다.
- 이 저장소가 공개라면 게시 기록, 성과, 프롬프트도 공개됩니다. Secrets는 공개되지 않습니다.
