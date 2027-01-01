import { z } from "zod";
import { KINDS, TOPICS } from "./config.js";

const tone = z.enum(["yellow", "dark"]).describe("바탕색. 앞 장과 번갈아 쓰면 넘기는 느낌이 살아남");

/** 첫 장 다음에 오는 장. 이야기에 맞는 모양을 골라 2~3장을 자유로운 순서로 잇습니다. */
export const SlideSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), tone, text: z.string().describe("큰 글씨 한마디. 40자 이내") }).strict(),
  z.object({
    type: z.literal("chat"), tone,
    messages: z.array(z.object({ from: z.enum(["me", "other"]), text: z.string() }).strict()).min(2).max(4).describe("말풍선. 각각 18자 이내"),
  }).strict(),
  z.object({
    type: z.literal("compare"), tone,
    sides: z.tuple([
      z.object({ label: z.string(), text: z.string() }).strict(),
      z.object({ label: z.string(), text: z.string() }).strict(),
    ]).describe("두 상황. label 12자, text 18자 이내"),
  }).strict(),
  z.object({
    type: z.literal("list"), tone,
    title: z.string().describe("16자 이내"),
    items: z.array(z.string()).min(2).max(4).describe("각각 14자 이내"),
    struck: z.boolean().optional().describe("지운 말처럼 줄을 그을 때만 true"),
  }).strict(),
  z.object({
    type: z.literal("todo"), tone,
    action: z.string().describe("오늘 할 일. 18자 이내"),
    detail: z.string().optional().describe("필요할 때만. 45자 이내"),
  }).strict(),
]);
export type Slide = z.infer<typeof SlideSchema>;

const common = {
  slides: z.array(SlideSchema).min(2).max(3),
  caption: z.string().describe("인스타그램 본문. 2~4문장. 해시태그는 넣지 않음"),
  hashtags: z.array(z.string()).describe("# 없이 1~3개"),
};

const PunchSchema = z.object({
  hook: z.string().describe("첫 장. 30자 이내의 단정적인 한 문장"),
  emphasis: z.string().describe("hook에서 형광펜으로 칠할 부분. hook에 있는 글자 그대로, 10자 이내"),
  ...common,
});

/** 명언은 카드에 직접 쓰지 않고 목록의 id로만 가리킵니다. 지어낸 명언이 끼어들 길을 막기 위해서입니다. */
const QuoteRefSchema = z.object({
  quote_id: z.string().describe("data/quotes.json에 있는 id"),
  ...common,
});

export type Kind = (typeof KINDS)[number];
export type Topic = (typeof TOPICS)[number];

/** 원문을 직접 확인한 명언. 사람이 검토한 PR로만 늘립니다. */
export const QuoteSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  topic: z.enum(TOPICS),
  text: z.string().min(1).describe("원문에서 직접 옮긴 한국어"),
  original: z.string().min(1),
  person: z.string().min(1),
  about: z.string().min(1).describe("인물을 모르는 사람을 위한 짧은 소개"),
  source: z.string().min(1).describe("책·편지 이름과 위치"),
  url: z.url().describe("원문을 확인한 주소"),
}).strict();
export type Quote = z.infer<typeof QuoteSchema>;

/** data/queue.json에 저장하는 모양 */
const StoredCardSchema = z.discriminatedUnion("kind", [
  QuoteRefSchema.extend({ kind: z.literal("quote") }).strict(),
  PunchSchema.extend({ kind: z.literal("punch") }).strict(),
]);
type StoredCard = z.infer<typeof StoredCardSchema>;

/** 명언 카드의 첫 장(hook)은 목록에서 채웁니다. 나머지 코드는 모든 카드에 hook이 있다고 보면 됩니다. */
export type QuoteCard = Extract<StoredCard, { kind: "quote" }> & { hook: string; quote: Quote };
export type Card = Exclude<StoredCard, { kind: "quote" }> | QuoteCard;

export const StoredEntrySchema = z.object({ topic: z.enum(TOPICS), card: StoredCardSchema }).strict();
export type StoredEntry = z.infer<typeof StoredEntrySchema>;
export interface QueueEntry {
  topic: Topic;
  card: Card;
}

export const PostRecordSchema = z.object({
  publish_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  due_at: z.string(),
  mode: z.enum(["draft", "publish"]),
  kind: z.enum(KINDS),
  topic: z.enum(TOPICS),
  hook: z.string(),
  buffer_post_id: z.string(),
  metrics: z.record(z.string(), z.number()).nullable(),
  metrics_updated_at: z.string().nullable(),
});
export type PostRecord = z.infer<typeof PostRecordSchema>;
