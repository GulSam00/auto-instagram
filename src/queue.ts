import { checkCard } from "./check.js";
import { CONFIG, KINDS, TOPICS } from "./config.js";
import { layoutOf } from "./slides.js";
import type { Kind, PostRecord, QueueEntry, Topic } from "./schema.js";

/** 임시 저장은 시험용이므로, 실제로 게시한 기록만 카드를 쓴 것으로 봅니다. */
export const livePosts = (posts: PostRecord[]): PostRecord[] => posts.filter((post) => post.mode === "publish");

/** 아직 게시하지 않은 카드. 재고 파일은 주간 작성만, 게시 기록은 매일 실행만 고치므로 서로 충돌하지 않습니다. */
export function pendingCards(queue: QueueEntry[], posts: PostRecord[]): QueueEntry[] {
  const used = new Set(livePosts(posts).map((post) => post.hook));
  return queue.filter(({ card }) => !used.has(card.hook));
}

/**
 * 형식은 매일, 소재는 형식이 한 바퀴 돈 뒤에 바꿔서 4번마다 모든 조합이 한 번씩 나옵니다.
 * 한 형식에 한 소재만 붙으면 어느 쪽 덕에 반응이 좋은지 구분할 수 없기 때문입니다.
 */
export function planAt(index: number): { kind: Kind; topic: Topic } {
  return {
    kind: KINDS[index % KINDS.length] ?? "quote",
    topic: TOPICS[Math.floor(index / KINDS.length) % TOPICS.length] ?? "자기계발",
  };
}

/** 재고를 목표치까지 채우려면 어떤 형식과 소재를 어떤 순서로 써야 하는지 알려 줍니다. */
export function missingSlots(queue: QueueEntry[], posts: PostRecord[]): Array<{ kind: Kind; topic: Topic }> {
  const pending = pendingCards(queue, posts).length;
  const next = livePosts(posts).length + pending;
  return Array.from({ length: Math.max(0, CONFIG.queueTarget - pending) }, (_, i) => planAt(next + i));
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

/** 게시 기록뿐 아니라 재고 안에서 먼저 나갈 카드와도 비교합니다. 문제가 없으면 빈 배열입니다. */
export function checkQueue(queue: QueueEntry[], posts: PostRecord[]): string[] {
  const earlier = livePosts(posts).map(({ hook }) => ({ hook }));
  const problems: string[] = [];
  const layouts: string[] = [];
  for (const { topic, card } of pendingCards(queue, posts)) {
    if (card.kind === "quote" && card.quote.topic !== topic) problems.push(`"${card.hook}" 명언의 소재는 ${card.quote.topic}인데 카드는 ${topic}`);
    problems.push(...checkCard(card, earlier).map((problem) => `"${card.hook}" ${problem}`));
    // 구성까지 반복되면 찍어 낸 글처럼 보이므로, 가까운 두 카드와는 다르게 짭니다.
    if (layouts.slice(-2).includes(layoutOf(card))) problems.push(`"${card.hook}" 바로 앞 두 카드와 장 구성이 같음: ${layoutOf(card)}`);
    layouts.push(layoutOf(card));
    earlier.push({ hook: card.hook });
  }
  return problems;
}
