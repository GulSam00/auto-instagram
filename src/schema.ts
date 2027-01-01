import { z } from "zod";
import { KINDS, TOPICS } from "./config.js";

const common = {
  caption: z.string().describe("인스타그램 본문. 2~4문장. 해시태그는 넣지 않음"),
  hashtags: z.array(z.string()).describe("# 없이 1~3개"),
};

const PunchSchema = z.object({
  hook: z.string().describe("첫 장. 30자 이내의 단정적인 한 문장"),
  reason: z.string().describe("둘째 장. 찌른 이유를 40자 이내로"),
  action: z.string().describe("셋째 장 제목. 오늘 할 행동, 16자 이내"),
  action_detail: z.string().describe("셋째 장 설명. 50자 이내"),
  ...common,
});

const ChecklistSchema = z.object({
  hook: z.string().describe("첫 장 제목. 30자 이내"),
  question: z.string().describe("둘째 장 제목. 스스로 세어 보게 하는 질문, 16자 이내"),
  items: z.array(z.string()).describe("정확히 5개. 각각 14자 이내"),
  action_detail: z.string().describe("마지막 줄. 오늘 할 행동, 45자 이내"),
  ...common,
});

/** 명언은 카드에 직접 쓰지 않고 목록의 id로만 가리킵니다. 지어낸 명언이 끼어들 길을 막기 위해서입니다. */
const QuoteRefSchema = z.object({
  quote_id: z.string().describe("data/quotes.json에 있는 id"),
  reflection: z.string().describe("둘째 장. 명언을 지금 내 하루로 가져오는 질문이나 장면, 40자 이내"),
  action: z.string().describe("셋째 장 제목. 오늘 할 행동, 16자 이내"),
  action_detail: z.string().describe("셋째 장 설명. 50자 이내"),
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
  ChecklistSchema.extend({ kind: z.literal("checklist") }).strict(),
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
