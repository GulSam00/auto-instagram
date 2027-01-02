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

/** 본문의 두 말투. 한마디는 생각을 건네고, 질문은 답을 읽는 사람에게 맡깁니다. */
export const VOICES = ["한마디", "질문"] as const;
export type Voice = (typeof VOICES)[number];
/** 같은 말투가 이보다 길게 이어지지 않게 합니다. */
const VOICE_RUN = 2;
/** 권유가 이어지지 않게, 앞의 이만큼과 비교합니다. */
const ADVICE_GAP = 4;
const CAPTION_LIMIT = 60;
/** 어느 글에 붙여도 말이 되는 위로와 꾸밈말. 뜻 없이 그럴듯해 보여서 AI가 쓴 티가 납니다. */
const CLICHE = /늦지 않|괜찮아요|진짜예요|비로소|온전히|오롯이|여정/;

export const voiceOf = (caption: string): Voice => (caption.trim().endsWith("?") ? "질문" : "한마디");

/** 앞의 말투가 이미 VOICE_RUN번 이어졌으면 그 말투를, 아니면 null을 돌려줍니다. */
function exhaustedVoice(previous: Voice[]): Voice | null {
  const recent = previous.slice(-VOICE_RUN);
  const [first] = recent;
  return first && recent.length === VOICE_RUN && recent.every((voice) => voice === first) ? first : null;
}

/** 글을 쓰는 쪽이 고르면 한쪽으로 쏠리므로 말투는 코드가 무작위로 정합니다. */
export function pickVoices(count: number, previous: Voice[], random: () => number = Math.random): Voice[] {
  const voices = [...previous];
  for (let i = 0; i < count; i++) {
    const exhausted = exhaustedVoice(voices);
    const options = VOICES.filter((voice) => voice !== exhausted);
    voices.push(options[Math.floor(random() * options.length)] ?? "한마디");
  }
  return voices.slice(previous.length);
}

/**
 * 본문의 모양과 반복을 봅니다. 글맛의 문제일 뿐이라 매일 게시를 막는 checkCard가 아니라 재고 검사에만 둡니다.
 * previous는 먼저 나갈 카드들의 본문입니다.
 */
function captionProblems(caption: string, previous: string[]): string[] {
  const advises = (text: string) => /[보주]세요/.test(text);
  const problems: string[] = [];
  if (caption.includes("#")) problems.push("caption: 해시태그는 코드가 붙이므로 쓰지 않음");
  if (/[.?!]\s+\S|\n/.test(caption.trim())) problems.push("caption: 한 문장만");
  if ([...caption].length > CAPTION_LIMIT) problems.push(`caption: ${CAPTION_LIMIT}자를 넘음`);
  if (/적이 있어요/.test(caption)) problems.push("caption: 화자의 경험담처럼 읽힘");
  if (/야 (해요|합니다|돼요|됩니다)/.test(caption)) problems.push("caption: 훈계처럼 들림");
  const cliche = CLICHE.exec(caption);
  if (cliche) problems.push(`caption: 상투어 "${cliche[0]}"`);
  if (advises(caption) && previous.slice(-ADVICE_GAP).some(advises)) problems.push(`caption: 앞 ${ADVICE_GAP}개 안에 권유("보세요", "주세요")가 이미 있음`);
  if (exhaustedVoice(previous.map(voiceOf)) === voiceOf(caption)) problems.push(`caption: ${voiceOf(caption)}이 ${VOICE_RUN}번 넘게 이어짐`);
  return problems;
}

/** 게시 기록뿐 아니라 재고 안에서 먼저 나갈 카드와도 비교합니다. 문제가 없으면 빈 배열입니다. */
export function checkQueue(queue: QueueEntry[], posts: PostRecord[]): string[] {
  const earlier = livePosts(posts).map(({ hook }) => ({ hook }));
  const problems: string[] = [];
  const layouts: string[] = [];
  const captions: string[] = [];
  for (const { topic, card } of pendingCards(queue, posts)) {
    if (card.kind === "quote" && card.quote.topic !== topic) problems.push(`"${card.hook}" 명언의 소재는 ${card.quote.topic}인데 카드는 ${topic}`);
    problems.push(...checkCard(card, earlier).map((problem) => `"${card.hook}" ${problem}`));
    // 구성까지 반복되면 찍어 낸 글처럼 보이므로, 가까운 두 카드와는 다르게 짭니다.
    if (layouts.slice(-2).includes(layoutOf(card))) problems.push(`"${card.hook}" 바로 앞 두 카드와 장 구성이 같음: ${layoutOf(card)}`);
    layouts.push(layoutOf(card));
    problems.push(...captionProblems(card.caption, captions).map((problem) => `"${card.hook}" ${problem}`));
    captions.push(card.caption);
    earlier.push({ hook: card.hook });
  }
  return problems;
}
