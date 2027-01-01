import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BufferClient } from "../src/buffer.js";
import { kstDate, nextPublishAt, yearProgress } from "../src/calendar.js";
import { checkCard, similarity } from "../src/check.js";
import { bestHooks, generateCard } from "../src/generate.js";
import { nextPlan, publishNext, refreshMetrics } from "../src/pipeline.js";
import { SAMPLES } from "../src/samples.js";
import type { Card, PostRecord } from "../src/schema.js";
import { renderHtml } from "../src/template.js";

const PUNCH = SAMPLES[0] as Extract<Card, { kind: "punch" }>;
const NOW = new Date("2027-01-04T23:47:00Z"); // 한국 시간 1월 5일 08:47
const record = (over: Partial<PostRecord> = {}): PostRecord => ({
  publish_date: "2027-01-04", due_at: "2027-01-04T11:00:00.000Z", mode: "publish", kind: "punch", topic: "자기계발",
  hook: "전혀 다른 문장", buffer_post_id: "old", metrics: null, metrics_updated_at: null, ...over,
});
afterEach(() => vi.unstubAllGlobals());

describe("52주 눈금", () => {
  it.each([
    ["2027-01-01", 1], ["2027-01-07", 1], ["2027-01-08", 2], ["2027-07-01", 26],
    ["2027-12-30", 52], ["2027-12-31", 52], ["2028-12-31", 52], ["2028-01-01", 1],
  ])("%s은 %i주째", (date, week) => {
    const progress = yearProgress(new Date(`${date}T20:00:00+09:00`));
    expect(progress.week).toBe(week);
    expect(progress.week + progress.remaining).toBe(52);
  });
  it("UTC로는 전날이어도 한국 날짜로 센다", () => {
    expect(yearProgress(new Date("2026-12-31T16:00:00Z"))).toEqual({ year: 2027, week: 1, remaining: 51 });
  });
  it("모든 카드에 52칸을 그리고 지난 주만큼 채운다", () => {
    for (const html of renderHtml(PUNCH, { year: 2027, week: 26, remaining: 26 })) {
      expect(html.match(/<i class="on">/g)).toHaveLength(26);
      expect(html.match(/<i[ >]/g)).toHaveLength(52);
    }
  });
});

describe("게시 시각", () => {
  it("아침 실행은 당일 저녁 8시, 늦은 실행은 다음 날", () => {
    expect(nextPublishAt(NOW, 20).toISOString()).toBe("2027-01-05T11:00:00.000Z");
    expect(kstDate(nextPublishAt(new Date("2027-01-05T10:45:00Z"), 20))).toBe("2027-01-06");
  });
  it("6번마다 모든 형식·소재 조합이 나온다", () => {
    expect(new Set(Array.from({ length: 6 }, (_, i) => JSON.stringify(nextPlan(i)))).size).toBe(6);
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
  it("본문과 점검표 항목도 검사한다", () => {
    expect(checkCard({ ...PUNCH, caption: "통계로 증명된 방법" }, [])).not.toEqual([]);
    const list = SAMPLES[1] as Extract<Card, { kind: "checklist" }>;
    expect(checkCard({ ...list, items: list.items.slice(1) }, [])).toContain("items: 5개가 아님");
  });
});

describe("문장 생성", () => {
  const claude = (...replies: unknown[]) => {
    const prompts: string[] = [];
    const client = new Anthropic({
      apiKey: "test", maxRetries: 0,
      fetch: async (_url, init) => {
        prompts.push(String(init?.body));
        return Response.json({
          id: "m", type: "message", role: "assistant", model: "test", stop_reason: "end_turn", stop_sequence: null,
          content: [{ type: "text", text: JSON.stringify(replies.shift()) }], usage: { input_tokens: 1, output_tokens: 1 },
        });
      },
    });
    return { client, prompts };
  };
  const { kind: _kind, ...draft } = PUNCH;

  it("규칙에 걸리면 이유를 알려 주고 다시 쓴다", async () => {
    const { client, prompts } = claude({ ...draft, hook: "연구에 따르면 늦었다" }, draft, { approved: true, reason: "" });
    expect((await generateCard("punch", "자기계발", [], client)).hook).toBe(PUNCH.hook);
    expect(prompts).toHaveLength(3);
    expect(prompts[1]).toContain("연구·전문가를 근거로 내세움");
  });
  it("검수자가 계속 막으면 게시하지 않는다", async () => {
    const no = { approved: false, reason: "어색함" };
    const { client } = claude(draft, no, draft, no, draft, no);
    await expect(generateCard("punch", "자기계발", [], client)).rejects.toThrow("게시하지 않음");
  });
  it("성과 표본이 6개보다 적으면 참고하지 않는다", () => {
    const many = Array.from({ length: 6 }, (_, i) => record({ hook: `문장 ${i}`, metrics: { views: 100, saves: i, shares: 0 } }));
    expect(bestHooks(many.slice(1))).toEqual([]);
    expect(bestHooks(many)[0]).toBe("문장 5");
  });
});

describe("Buffer 예약", () => {
  function fakeBuffer({ paused = false, scheduled = [] as string[], createError = "" } = {}) {
    const calls: Array<{ url: string; body: string; headers: Headers }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const body = typeof init.body === "string" ? init.body : "";
      calls.push({ url, body, headers: new Headers(init.headers) });
      if (url.startsWith("https://uploads.")) return Response.json({ id: `asset-${calls.length}`, status: "ready" }, { status: 201 });
      if (body.includes("organizations")) return Response.json({ data: { account: { organizations: [{ id: "org" }] } } });
      if (body.includes("query Channels")) return Response.json({ data: { channels: [{ id: "ig", name: "c", service: "instagram", isQueuePaused: paused }] } });
      if (body.includes("query Posts")) return Response.json({ data: { posts: { edges: scheduled.map((dueAt) => ({ node: { dueAt } })) } } });
      if (body.includes("query Post(")) return Response.json({ errors: [{ message: "NOT_FOUND" }] });
      return Response.json({ data: { createPost: createError ? { message: createError } : { post: { id: "new" } } } });
    });
    return calls;
  }
  const deps = (mode: PostRecord["mode"] = "publish") => ({
    buffer: new BufferClient("SECRET", 0), channelId: "ig", mode,
    generate: vi.fn(async () => PUNCH), render: vi.fn(async (pages: string[]) => pages.map(() => Buffer.from("jpg"))),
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
    expect(d.generate).not.toHaveBeenCalled();
    expect(created(calls)).toHaveLength(0);
  });
  it("Buffer에서 채널을 멈추면 만들지 않는다", async () => {
    fakeBuffer({ paused: true });
    await expect(publishNext([], deps(), NOW)).rejects.toThrow("일시 정지");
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
