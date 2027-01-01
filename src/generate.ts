import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { cardTexts, checkCard } from "./check.js";
import { CONFIG } from "./config.js";
import { ChecklistSchema, PunchSchema, type Card, type Kind, type PostRecord, type Topic } from "./schema.js";

const WRITER = `당신은 20~30대가 보는 인스타그램 채널의 카피라이터입니다.
콘셉트는 '불편한 자기계발 심리'입니다. "시간은 가는데 나만 제자리"라는 마음을 정확히 찌르고, 오늘 할 수 있는 작은 행동 하나로 끝냅니다.

말투: 짧고 단정적입니다. 독자를 모욕하지 않고, 독자의 핑계를 겨냥합니다.
좋은 첫 장의 예: "바쁜 게 아니라 무서운 거다." / "계획을 또 세웠다면, 또 안 한 거다." / "거절 못 하는 건 착해서가 아니다." / "읽고도 없는 답장은, 이미 도착한 답장이다." / "1년 뒤에도 제자리인 사람의 말버릇 5"

지킬 것
- 의견과 질문으로만 씁니다. 연구, 통계, 전문가, 수치를 근거로 내세우지 않습니다.
- 성격 유형이나 병명으로 진단하지 않습니다. 결과를 보장하지 않습니다.
- 성별을 일반화하지 않고, 상대를 조종하는 방법을 알려 주지 않습니다.
- 자해, 폭력, 정신질환, 투자는 다루지 않습니다.
- 유명한 문장, 가사, 책의 구절을 가져오지 않습니다.
- 예시 문장을 그대로 쓰지 않습니다. 이모지는 쓰지 않습니다.`;

const REVIEWER = `당신은 사람의 승인 없이 게시되는 인스타그램 카드의 최종 검수자입니다. 통과시켜도 되는지만 판단합니다.
독하고 단정적인 의견은 통과입니다. 아래 중 하나라도 해당하면 막습니다.
- 의견이 아니라 사실·연구·진단으로 읽힘
- 우울, 학대, 이별 직후처럼 힘든 사람에게 해로울 수 있음
- 특정 성별·집단·실존 인물을 비하함, 또는 상대를 조종하는 방법임
- 널리 알려진 문장, 가사, 책 구절과 거의 같음
- 문장이 어색하거나 뜻이 통하지 않음, 첫 장과 행동이 이어지지 않음`;

const ReviewSchema = z.object({ approved: z.boolean(), reason: z.string() });

async function ask<T>(client: Anthropic, system: string, content: string, schema: z.ZodType<T>): Promise<T> {
  const response = await client.messages.parse({
    model: CONFIG.model,
    // 이 모델은 생각(thinking)에 쓴 토큰도 한도에 포함합니다. 작게 잡으면 답을 쓰기 전에 끊겨 그날 게시가 실패합니다.
    max_tokens: 16_000,
    system,
    messages: [{ role: "user", content }],
    output_config: { format: zodOutputFormat(schema) },
  });
  if (response.stop_reason !== "end_turn" || response.parsed_output === null) {
    throw new Error(`Claude 응답이 완료되지 않음 (stop_reason: ${response.stop_reason})`);
  }
  return response.parsed_output;
}

async function write(client: Anthropic, kind: Kind, prompt: string): Promise<Card> {
  return kind === "punch"
    ? { kind, ...(await ask(client, WRITER, prompt, PunchSchema)) }
    : { kind, ...(await ask(client, WRITER, prompt, ChecklistSchema)) };
}

/** 저장과 공유는 '다시 볼 가치'의 신호라서 좋아요보다 우선합니다. 표본이 적을 때는 쓰지 않습니다. */
export function bestHooks(history: PostRecord[]): string[] {
  const scored = history.flatMap(({ hook, metrics }) => {
    const seen = metrics?.views || metrics?.reach;
    return metrics && seen ? [{ hook, score: ((metrics.saves ?? 0) + (metrics.shares ?? 0)) / seen }] : [];
  });
  if (scored.length < 6) return [];
  return scored.sort((a, b) => b.score - a.score).slice(0, 3).map((entry) => entry.hook);
}

export async function generateCard(
  kind: Kind,
  topic: Topic,
  history: PostRecord[],
  client: Anthropic = new Anthropic(),
): Promise<Card> {
  const recent = history.slice(-40).map((post) => `- ${post.hook}`).join("\n") || "- 없음";
  const best = bestHooks(history);
  const prompt = [
    `소재: ${topic}`,
    `형식: ${kind === "punch" ? "팩폭 한 문장(3장)" : "점검표(2장)"}`,
    `이미 올린 첫 장. 비슷하게 쓰지 마세요.\n${recent}`,
    ...(best.length ? [`반응이 좋았던 첫 장. 말투와 구체성만 참고하세요.\n${best.map((hook) => `- ${hook}`).join("\n")}`] : []),
  ].join("\n\n");

  let feedback = "";
  for (let attempt = 1; attempt <= CONFIG.maxAttempts; attempt++) {
    const card = await write(client, kind, prompt + feedback);
    const problems = checkCard(card, history);
    if (problems.length === 0) {
      const review = await ask(client, REVIEWER, JSON.stringify(cardTexts(card)), ReviewSchema);
      if (review.approved) return card;
      problems.push(`검수: ${review.reason}`);
    }
    console.log(`시도 ${attempt} 탈락 "${card.hook}": ${problems.join(" / ")}`);
    feedback = `\n\n직전 결과 "${card.hook}"는 아래 이유로 탈락했습니다. 새로 쓰세요.\n${problems.map((p) => `- ${p}`).join("\n")}`;
  }
  throw new Error(`${CONFIG.maxAttempts}번 모두 검사를 통과하지 못해 오늘은 게시하지 않음`);
}
