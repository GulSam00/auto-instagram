import type { PostRecord, QueueEntry, Quote, StoredEntry } from "./schema.js";

/** 카드의 quote_id를 목록의 명언으로 바꿉니다. 목록에 없는 id는 오타나 지어낸 명언이므로 바로 실패시킵니다. */
export function attachQuotes(entries: StoredEntry[], quotes: Quote[]): QueueEntry[] {
  const byId = new Map(quotes.map((quote) => [quote.id, quote]));
  if (byId.size !== quotes.length) throw new Error("data/quotes.json에 같은 id가 두 번 있음");
  return entries.map(({ topic, card }) => {
    if (card.kind !== "quote") return { topic, card };
    const quote = byId.get(card.quote_id);
    if (!quote) throw new Error(`data/quotes.json에 없는 명언: ${card.quote_id}`);
    return { topic, card: { ...card, hook: quote.text, quote } };
  });
}

/** 아직 카드로 쓰지 않은 명언. 번역을 다듬어도 쓴 명언이 되살아나지 않게, 재고의 id와 게시한 문장을 모두 봅니다. */
export function unusedQuotes(quotes: Quote[], queue: QueueEntry[], live: PostRecord[]): Quote[] {
  const ids = new Set(queue.flatMap(({ card }) => (card.kind === "quote" ? [card.quote_id] : [])));
  const hooks = new Set(live.map(({ hook }) => hook));
  return quotes.filter(({ id, text }) => !ids.has(id) && !hooks.has(text));
}
