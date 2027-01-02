# auto-instagram

'1년 동안 성장하기' 글자 카드를 매일 만들어 Buffer로 인스타그램에 예약합니다.

매주: 문장 작성 → 검수 → 재고(`data/queue.json`)에 저장

매일: 재고에서 한 장 → 자동 검사 → 카드 제작 → Buffer 업로드 → 저녁 8시 예약 → 성과 저장

카드 아래의 52칸은 **게시일** 기준으로 올해 몇 주째인지만큼 채워집니다. 그 아래 큰 숫자는 이번 주를 포함해 다음 해 1월 1일까지 남은 주입니다(1주째는 52, 52주째는 1).

## 시작하기

1. 인스타그램 계정을 프로페셔널 계정으로 바꾸고 Buffer에 연결합니다.
2. Buffer의 **Settings > API**에서 키를 만듭니다. 권한에 `assets:write`와 게시물 읽기·쓰기, 성과 읽기를 포함합니다.
3. Buffer에 연결한 인스타그램 채널이 여러 개면, 게시할 계정의 아이디(@이름)를 확인합니다. 하나뿐이면 자동으로 찾습니다.

4. GitHub 저장소의 **Settings > Secrets and variables > Actions > Secrets**에 등록합니다. 키를 코드나 채팅에 붙여 넣지 마세요.

   | 이름 | 값 |
   |---|---|
   | `BUFFER_API_KEY` | 2번에서 만든 키 |
   | `BUFFER_CHANNEL_ID` | 선택. 인스타그램 채널이 여러 개일 때만 3번의 아이디(또는 `pnpm channels`로 찾은 채널 ID) |

5. **Actions > Daily post > Run workflow**를 `draft`로 실행합니다. Buffer의 임시 저장함에서 카드와 본문을 확인합니다.
6. 문제가 없으면 같은 화면의 **Variables** 탭에 `POST_MODE`를 `publish`로 추가합니다. 이때부터 매일 자동으로 게시됩니다.

## 멈추는 방법

- **카드 하나:** Buffer에서 저녁 8시 전에 삭제합니다. 그날은 다시 만들지 않습니다.
- **전체:** 저장소 변수 `POST_MODE`를 지웁니다. 이미 예약된 카드는 Buffer에서 따로 지워야 합니다.
- **새 카드 만들기:** Buffer에서 채널의 대기열을 일시 정지하면 새 카드를 만들지 않고 실패로 알립니다.

매일 결과는 이 저장소의 '게시 알림' 이슈에 댓글로 남습니다.

## 카드 재고

문장은 Claude 프로젝트의 예약 작업이 매주 [작성 기준](docs/content-guide.md)에 따라 씁니다. 그래서 Claude API 키가 필요하지 않습니다. 2주분(14장)을 채워 두므로 한 주를 빠뜨려도 게시가 이어집니다.

마음에 들지 않는 카드는 `data/queue.json`에서 지우거나 고치면 됩니다. 재고가 비면 게시하지 않고 실행이 실패합니다.

```bash
pnpm queue:plan    # 더 써야 할 형식과 소재, 피할 문장
pnpm queue:check   # 재고 전체 검사
pnpm queue:lines   # 검토할 문장만 모아 보기
```

명언은 원문을 확인한 `data/quotes.json`에서만 가져옵니다. 목록에 없는 명언을 가리키면 검사가 실패합니다. 명언을 더하는 기준은 작성 기준에 있습니다.

해시태그는 모든 게시물에 `#52주 #2027년 #자기계발` 세 개가 똑같이 붙습니다(`src/config.ts`의 `hashtags`). 연도는 게시일을 따라 바뀝니다.

## 로컬에서 확인하기

Node.js 22.12 이상, Chrome, Noto Sans CJK KR 글꼴이 필요합니다.

```bash
pnpm preview              # 키 없이 시안과 재고 카드 보기 (out 폴더)
pnpm preview 2027-07-01   # 그날의 52주 눈금으로 보기
pnpm test
```

## 구조

| 파일 | 하는 일 |
|---|---|
| `src/config.ts` | 채널 이름, 게시 시각, 재고 목표 |
| `docs/content-guide.md` | 문장 작성과 검수 기준 |
| `data/queue.json` | 게시를 기다리는 카드 |
| `data/quotes.json`, `src/quotes.ts` | 원문을 확인한 명언 목록과 카드에 연결하기 |
| `src/queue.ts` | 남은 카드 계산, 쓸 차례, 재고 검사 |
| `src/check.ts` | 금지 표현·길이·중복 검사 |
| `src/calendar.ts` | 한국 시간과 52주 계산 |
| `src/template.ts`, `src/render.ts` | 카드 디자인과 JPEG 저장 |
| `src/buffer.ts` | Buffer API |
| `src/pipeline.ts` | 전체 순서와 중복 예약 방지 |
| `data/posts.json` | 게시 기록과 성과 |

## 알아둘 한계

- 자동 검사는 금지어와 주간 작성 때의 AI 검수에 의존하므로 문제를 모두 잡지는 못합니다. 매일 알림을 확인하세요.
- Buffer의 성과는 하루에 한 번쯤 갱신되고, 게시 30일 뒤에는 멈춥니다.
- 이 저장소가 공개라면 아직 게시하지 않은 카드, 게시 기록, 성과, 작성 기준도 공개됩니다. Secrets는 공개되지 않습니다.
