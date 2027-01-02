import { afterEach, describe, expect, it, vi } from "vitest";
import { BufferClient } from "../src/buffer.js";
import { kstDate, nextPublishAt, yearProgress } from "../src/calendar.js";
import { checkCard, similarity } from "../src/check.js";
import { postText, publishNext, refreshMetrics } from "../src/pipeline.js";
import { bestHooks, checkQueue, missingSlots, pendingCards, pickVoices, planAt, voiceOf } from "../src/queue.js";
import { attachQuotes, unusedQuotes } from "../src/quotes.js";
import { CardOverflowError } from "../src/render.js";
import { SAMPLES } from "../src/samples.js";
import { StoredEntrySchema, type Card, type PostRecord, type QueueEntry, type Quote, type Slide, type StoredEntry } from "../src/schema.js";
import { renderHtml } from "../src/template.js";

const PUNCH = SAMPLES[0] as Extract<Card, { kind: "punch" }>;
const QUEUE: QueueEntry[] = SAMPLES.map((card) => ({ topic: "자기계발", card }));
const QUOTE: Quote = {
  id: "emerson", topic: "인간관계", text: "친구를 얻는 유일한 길은, 친구가 되어 주는 것이다.", original: "The only way to have a friend is to be one.",
  person: "에머슨", about: "미국 사상가", source: "「우정」", url: "https://example.com/friendship",
};
const STORED: StoredEntry = {
  topic: "인간관계",
  card: {
    kind: "quote", quote_id: "emerson", 
    slides: [
      { type: "list", tone: "dark", title: "쓰다가 지운 메시지", items: ["잘 지내?", "그냥"], struck: true },
      { type: "compare", tone: "yellow", sides: [{ label: "보낸 말", text: "없음" }, { label: "지운 말", text: "세 개" }] },
    ],
    caption: "오늘은 보내는 쪽이 되어 보세요.",
  },
};
const NOW = new Date("2027-01-04T23:47:00Z"); // 한국 시간 1월 5일 08:47
const record = (over: Partial<PostRecord> = {}): PostRecord => ({
  publish_date: "2027-01-04", due_at: "2027-01-04T11:00:00.000Z", mode: "publish", kind: "punch", topic: "자기계발",
  hook: "전혀 다른 문장", buffer_post_id: "old", metrics: null, metrics_updated_at: null, ...over,
});
afterEach(() => vi.unstubAllGlobals());

describe("52주 눈금", () => {
  it.each([
    ["2027-01-01", 1, 52], ["2027-01-07", 1, 52], ["2027-01-08", 2, 51], ["2027-07-01", 26, 27],
    ["2027-12-30", 52, 1], ["2027-12-31", 52, 1], ["2028-12-31", 52, 1], ["2028-01-01", 1, 52],
  ])("%s은 %i주째, 이번 주를 포함해 %i주 남음", (date, week, remaining) => {
    const progress = yearProgress(new Date(`${date}T20:00:00+09:00`));
    expect(progress).toMatchObject({ week, remaining });
  });
  it("UTC로는 전날이어도 한국 날짜로 센다", () => {
    expect(yearProgress(new Date("2026-12-31T16:00:00Z"))).toEqual({ year: 2027, week: 1, remaining: 52 });
  });
  it("모든 카드에 52칸을 그리고 지난 주만큼 채운다", () => {
    for (const html of renderHtml(PUNCH, { year: 2027, week: 26, remaining: 27 })) {
      expect(html.match(/<i class="on">/g)).toHaveLength(26);
      expect(html.match(/<i[ >]/g)).toHaveLength(52);
    }
  });
  it("아래에 다음 해까지 남은 주와 올해 몇 주째인지 쓴다", () => {
    for (const html of renderHtml(PUNCH, { year: 2027, week: 1, remaining: 52 })) {
      expect(html).toContain("<b>52</b><div><span>2028년까지</span><strong>주 남음</strong></div>");
      expect(html).toContain("<span>2027년의 1주</span>");
    }
  });
});

describe("게시 시각", () => {
  it("아침 실행은 당일 저녁 8시, 늦은 실행은 다음 날", () => {
    expect(nextPublishAt(NOW, 20).toISOString()).toBe("2027-01-05T11:00:00.000Z");
    expect(kstDate(nextPublishAt(new Date("2027-01-05T10:45:00Z"), 20))).toBe("2027-01-06");
  });
  it("4번마다 모든 형식·소재 조합이 나온다", () => {
    expect(new Set(Array.from({ length: 4 }, (_, i) => JSON.stringify(planAt(i)))).size).toBe(4);
  });
});

describe("자동 검사", () => {
  it("승인된 시안은 통과한다", () => {
    for (const card of SAMPLES) expect(checkCard(card, [])).toEqual([]);
  });
  it.each([
    "연구에 따르면 당신은 미루는 사람이다", "사람의 90%는 포기한다", "당신은 회피형이다",
    "이 방법이면 재회를 보장한다", "여자들은 이런 말을 싫어한다", "지금 이 코인을 봐라",
  ])("막는다: %s", (hook) => expect(checkCard({ ...PUNCH, hook }, [])).not.toEqual([]));
  it("조사만 바꾼 문장은 중복으로 본다", () => {
    expect(similarity("바쁜 게 아니라 무서운 거다.", "바쁜 것이 아니라 무서운 거다")).toBeGreaterThanOrEqual(0.5);
    expect(checkCard(PUNCH, [record({ hook: "바쁜 게 아니라, 무서운 거다" })])[0]).toContain("비슷함");
  });
  it("본문과 강조할 부분도 검사한다", () => {
    expect(checkCard({ ...PUNCH, caption: "통계로 증명된 방법" }, [])).not.toEqual([]);
    expect(checkCard({ ...PUNCH, emphasis: "없는 말" }, [])[0]).toContain("emphasis");
    expect(renderHtml(PUNCH, { year: 2027, week: 1, remaining: 52 })[0]).toContain("<mark>무서운 거다</mark>");
  });
});

describe("장 구성", () => {
  const draw = (card: Card) => renderHtml(card, { year: 2027, week: 1, remaining: 52 });
  it("첫 장 뒤에 고른 장을 순서대로 그린다", () => {
    for (const card of SAMPLES) expect(draw(card)).toHaveLength(card.slides.length + 1);
    expect(draw(SAMPLES[1]!)[1]).toContain('<div class="me">그럼요!</div>');
  });
  it("모든 장의 글을 검사한다", () => {
    const bad = (slide: Slide) => checkCard({ ...PUNCH, slides: [slide, ...PUNCH.slides] }, [])[0];
    expect(bad({ type: "list", tone: "dark", title: "목록", items: ["통계로 증명됨", "둘"] })).toContain("2장");
    expect(bad({ type: "chat", tone: "dark", messages: [{ from: "me", text: "가".repeat(23) }, { from: "other", text: "응" }] })).toContain("22자");
  });
  it("3~4장이 아니면 받지 않는다", () => {
    const entry = { topic: "자기계발", card: PUNCH };
    expect(StoredEntrySchema.safeParse(entry).success).toBe(true);
    for (const slides of [PUNCH.slides.slice(1), [...PUNCH.slides, ...PUNCH.slides]]) {
      expect(StoredEntrySchema.safeParse({ ...entry, card: { ...PUNCH, slides } }).success).toBe(false);
    }
  });
  it("가까운 카드와 구성이 같으면 막는다", () => {
    const twin: QueueEntry = { topic: "자기계발", card: { ...PUNCH, hook: "전혀 다른 이야기다", emphasis: "이야기" } };
    expect(checkQueue([...QUEUE, twin], [])[0]).toContain("장 구성이 같음");
  });
});

describe("명언 카드", () => {
  const [entry] = attachQuotes([STORED], [QUOTE]);
  it("첫 장에 목록의 문장과 인물·출처를 넣고, 본문에는 되풀이하지 않는다", () => {
    expect(entry?.card.hook).toBe(QUOTE.text);
    const [cover] = renderHtml(entry!.card, { year: 2027, week: 1, remaining: 52 });
    for (const text of [QUOTE.text, QUOTE.person, QUOTE.source]) expect(cover?.replaceAll("\u00a0", " ")).toContain(text);
    expect(postText(entry!.card, 2027)).toBe(`${STORED.card.caption}\n\n#52주 #2027년 #자기계발`);
    expect(checkQueue([entry!], [])).toEqual([]);
  });
  it("목록에 없는 명언, 겹치는 id, 소재가 다른 명언은 막는다", () => {
    expect(() => attachQuotes([STORED], [])).toThrow("없는 명언");
    expect(() => attachQuotes([], [QUOTE, QUOTE])).toThrow("같은 id");
    expect(checkQueue([{ ...entry!, topic: "자기계발" }], [])[0]).toContain("소재");
  });
  it("재고에 있거나 이미 게시한 명언은 다시 권하지 않는다", () => {
    expect(unusedQuotes([QUOTE], [], [])).toEqual([QUOTE]);
    expect(unusedQuotes([QUOTE], [entry!], [])).toEqual([]);
    expect(unusedQuotes([QUOTE], [], [record({ hook: QUOTE.text })])).toEqual([]);
  });
  it("모든 카드에 같은 해시태그 세 개가 붙고 연도는 게시일을 따른다", () => {
    for (const card of [PUNCH, entry!.card]) expect(postText(card, 2027).split("\n").at(-1)).toBe("#52주 #2027년 #자기계발");
    expect(postText(PUNCH, 2028)).toContain("#2028년");
  });
});

describe("카드 재고", () => {
  it("실제로 게시한 카드만 쓴 것으로 보고, 시험용 임시 저장은 세지 않는다", () => {
    expect(pendingCards(QUEUE, [record({ hook: PUNCH.hook, mode: "draft" })])).toHaveLength(2);
    expect(pendingCards(QUEUE, [record({ hook: PUNCH.hook })])).toEqual([QUEUE[1]]);
  });
  it("부족한 만큼만, 이어질 차례대로 쓰게 한다", () => {
    const slots = missingSlots(QUEUE, [record()]);
    expect(slots).toHaveLength(12);
    expect(slots[0]).toEqual(planAt(3));
  });
  it("재고 안에서 겹치는 문장도 잡는다", () => {
    expect(checkQueue(QUEUE, [])).toEqual([]);
    const twin = { topic: "인간관계" as const, card: { ...PUNCH, hook: "바쁜 게 아니라, 무서운 거다" } };
    expect(checkQueue([...QUEUE, twin], [])[0]).toContain("비슷함");
  });
  // 본문만 보도록 첫 장과 구성은 서로 다르게 둡니다.
  const HOOKS = ["바쁜 척한다.", "연락이 끊겼다.", "숨만 쉬었다."];
  const withCaptions = (...captions: string[]) =>
    checkQueue(captions.map((caption, i) => {
      const hook = HOOKS[i]!;
      const slides: Slide[] = Array.from({ length: i + 1 }, () => ({ type: "text", tone: "dark", text: "한마디" }));
      return { topic: "자기계발", card: { ...PUNCH, hook, emphasis: hook, slides, caption } };
    }), []);
  it("본문은 한 문장이고, 경험담이나 훈계가 아니어야 한다", () => {
    expect(withCaptions("작은 일이 제일 쉬워요.")).toEqual([]);
    for (const [caption, reason] of [
      ["했나요? 정말요?", "한 문장"], ["좋아요 #자기계발", "해시태그"], ["가".repeat(61), "60자"],
      ["창을 닫은 적이 있어요.", "경험담"], ["지금 시작해야 해요.", "훈계"], ["지금도 늦지 않아요.", "상투어"],
    ] as const) expect(withCaptions(caption)[0]).toContain(reason);
  });
  it("권유와 같은 말투가 이어지면 막는다", () => {
    expect(withCaptions("하나만 적어 보세요.", "좋은 시간을 주세요.")[0]).toContain("권유");
    expect(withCaptions("쉬워요.", "편해요.", "어땠나요?")).toEqual([]);
    expect(withCaptions("쉬워요.", "편해요.", "충분해요.")[0]).toContain("이어짐");
  });
  it("말투는 무작위로 정하되 세 번 이어지지 않는다", () => {
    expect(pickVoices(4, [], () => 0)).toEqual(["한마디", "한마디", "질문", "한마디"]);
    expect(pickVoices(2, ["질문", "질문"], () => 0.99)).toEqual(["한마디", "질문"]);
    expect(voiceOf("어땠나요?")).toBe("질문");
  });
  it("성과 표본이 6개보다 적으면 참고하지 않는다", () => {
    const many = Array.from({ length: 6 }, (_, i) => record({ hook: `문장 ${i}`, metrics: { views: 100, saves: i, shares: 0 } }));
    expect(bestHooks(many.slice(1))).toEqual([]);
    expect(bestHooks(many)[0]).toBe("문장 5");
  });
});

describe("Buffer 예약", () => {
  function fakeBuffer({ paused = false, scheduled = [] as string[], channels = [["ig", "instagram"]], createError = "" } = {}) {
    const calls: Array<{ url: string; body: string; headers: Headers }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const body = typeof init.body === "string" ? init.body : "";
      calls.push({ url, body, headers: new Headers(init.headers) });
      if (url.startsWith("https://uploads.")) return Response.json({ id: `asset-${calls.length}`, status: "ready" }, { status: 201 });
      if (body.includes("organizations")) return Response.json({ data: { account: { organizations: [{ id: "org" }] } } });
      if (body.includes("query Channels")) return Response.json({ data: { channels: channels.map(([id, service, name = "c"]) => ({ id, name, service, isQueuePaused: paused })) } });
      if (body.includes("query Posts")) return Response.json({ data: { posts: { edges: scheduled.map((dueAt) => ({ node: { dueAt } })) } } });
      if (body.includes("query Post(")) return Response.json({ errors: [{ message: "NOT_FOUND" }] });
      return Response.json({ data: { createPost: createError ? { message: createError } : { post: { id: "new" } } } });
    });
    return calls;
  }
  const deps = (mode: PostRecord["mode"] = "publish") => ({
    buffer: new BufferClient("SECRET", 0), channelId: "ig", mode,
    queue: QUEUE, render: vi.fn(async (pages: string[]) => pages.map(() => Buffer.from("jpg"))),
  });
  const created = (calls: ReturnType<typeof fakeBuffer>) => calls.filter((c) => c.body.includes("mutation CreatePost"));

  it("3장을 올리고 저녁 8시로 예약한다", async () => {
    const calls = fakeBuffer();
    const result = await publishNext([], deps(), NOW);
    expect(result).toMatchObject({ publish_date: "2027-01-05", buffer_post_id: "new", mode: "publish" });
    const uploads = calls.filter((c) => c.url.startsWith("https://uploads."));
    expect(uploads).toHaveLength(3);
    expect(uploads[0]?.headers.get("upload-length")).toBe("3");
    expect(JSON.parse(created(calls)[0]!.body).variables.input).toMatchObject({
      channelId: "ig", mode: "customScheduled", schedulingType: "automatic", dueAt: "2027-01-05T11:00:00.000Z", saveToDraft: false,
      text: expect.stringContaining("#52주 #2027년 #자기계발"),
      metadata: { instagram: { type: "post", shouldShareToFeed: true } },
    });
  });
  it("임시 저장 모드에서는 게시되지 않는다", async () => {
    const calls = fakeBuffer();
    await publishNext([], deps("draft"), NOW);
    expect(JSON.parse(created(calls)[0]!.body).variables.input.saveToDraft).toBe(true);
  });
  it("기록이나 Buffer에 이미 있으면 다시 예약하지 않는다", async () => {
    const calls = fakeBuffer({ scheduled: ["2027-01-05T11:00:00.000Z"] });
    const d = deps();
    expect(await publishNext([record({ publish_date: "2027-01-05" })], d, NOW)).toBeNull();
    expect(await publishNext([], d, NOW)).toBeNull();
    expect(d.render).not.toHaveBeenCalled();
    expect(created(calls)).toHaveLength(0);
  });
  it("인스타그램 채널이 하나면 ID 없이 쓰고, 여러 개면 아이디나 ID로 고른다", async () => {
    const pick = (channels: string[][], id?: string) => {
      fakeBuffer({ channels });
      return new BufferClient("SECRET", 0).instagramChannel(id);
    };
    const two = [["a", "instagram", "My_Life"], ["b", "instagram", "week52"], ["t", "threads"]];
    expect((await pick([["t", "threads"], ["a", "instagram"]], "잘못된 값")).id).toBe("a");
    expect((await pick(two, " b\n")).id).toBe("b");
    expect((await pick(two, "@my_life")).id).toBe("a");
    await expect(pick(two, "my")).rejects.toThrow("2개");
    await expect(pick(two)).rejects.toThrow("2개");
    await expect(pick([["t", "threads"]])).rejects.toThrow("연결된 인스타그램 채널이 없음");
  });
  it("Buffer에서 채널을 멈추면 만들지 않는다", async () => {
    fakeBuffer({ paused: true });
    await expect(publishNext([], deps(), NOW)).rejects.toThrow("일시 정지");
  });
  it("검사에 걸리거나 글자가 넘치는 카드는 건너뛴다", async () => {
    fakeBuffer();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bad: QueueEntry = { topic: "인간관계", card: { ...PUNCH, hook: "연구에 따르면 늦었다" } };
    const d = { ...deps(), queue: [bad, ...QUEUE] };
    d.render.mockRejectedValueOnce(new CardOverflowError());
    expect(await publishNext([], d, NOW)).toMatchObject({ hook: SAMPLES[1]?.hook });
  });
  it("재고가 비거나 브라우저가 고장 나면 게시하지 않고 알린다", async () => {
    const calls = fakeBuffer();
    await expect(publishNext([], { ...deps(), queue: [] }, NOW)).rejects.toThrow("쓸 수 있는 카드가 없어");
    const broken = deps();
    broken.render.mockRejectedValue(new Error("브라우저 없음"));
    await expect(publishNext([], broken, NOW)).rejects.toThrow("브라우저 없음");
    expect(created(calls)).toHaveLength(0);
  });
  it("생성 실패는 재시도하지 않고 이유를 알린다", async () => {
    const calls = fakeBuffer({ createError: "한도 초과" });
    await expect(publishNext([], deps(), NOW)).rejects.toThrow("한도 초과");
    expect(created(calls)).toHaveLength(1);
  });
  it("성과 수집 실패가 기록을 망가뜨리지 않는다", async () => {
    fakeBuffer();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await refreshMetrics([record()], new BufferClient("SECRET", 0), NOW)).toEqual([record()]);
  });
});
