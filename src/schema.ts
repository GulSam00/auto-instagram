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
  hook: z.string().describe("첫 장 제목. 30자 이내. 항목 수 5를 포함"),
  question: z.string().describe("둘째 장 제목. 스스로 세어 보게 하는 질문, 16자 이내"),
  items: z.array(z.string()).describe("정확히 5개. 각각 14자 이내"),
  action_detail: z.string().describe("마지막 줄. 3개 이상일 때 오늘 할 행동, 45자 이내"),
  ...common,
});

export type Kind = (typeof KINDS)[number];
export type Topic = (typeof TOPICS)[number];

export const CardSchema = z.discriminatedUnion("kind", [
  PunchSchema.extend({ kind: z.literal("punch") }).strict(),
  ChecklistSchema.extend({ kind: z.literal("checklist") }).strict(),
]);
export type Card = z.infer<typeof CardSchema>;

export const QueueEntrySchema = z.object({ topic: z.enum(TOPICS), card: CardSchema }).strict();
export type QueueEntry = z.infer<typeof QueueEntrySchema>;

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
