import { checkCard } from "./check.js";
import type { BufferClient } from "./buffer.js";
import { kstDate, nextPublishAt, yearProgress } from "./calendar.js";
import { CONFIG } from "./config.js";
import { livePosts, pendingCards } from "./queue.js";
import { CardOverflowError } from "./render.js";
import type { Card, PostRecord, QueueEntry } from "./schema.js";
import { slideTexts } from "./slides.js";
import { renderHtml } from "./template.js";

export interface Deps {
  buffer: BufferClient;
  channelId: string | undefined;
  mode: PostRecord["mode"];
  queue: QueueEntry[];
  render: (pages: string[]) => Promise<Buffer[]>;
}

/** 재고 순서대로 살펴 검사를 통과하고 카드에 들어가는 첫 번째를 고릅니다. 한 장이 잘못돼도 그날 게시가 멈추지 않게 합니다. */
async function pickCard(posts: PostRecord[], deps: Deps, dueAt: Date): Promise<QueueEntry & { images: Buffer[] }> {
  for (const entry of pendingCards(deps.queue, posts)) {
    const problems = checkCard(entry.card, livePosts(posts));
    if (problems.length === 0) {
      try {
        return { ...entry, images: await deps.render(renderHtml(entry.card, yearProgress(dueAt))) };
      } catch (error) {
        if (!(error instanceof CardOverflowError)) throw error;
        problems.push(error.message);
      }
    }
    console.warn(`건너뜀 "${entry.card.hook}": ${problems.join(" / ")}`);
  }
  throw new Error("쓸 수 있는 카드가 없어 게시하지 않음. data/queue.json을 채우세요.");
}

/** 본문, (명언이면 원문과 출처), 해시태그 순서. 고정 태그는 항상 맨 앞이고 카드에 또 있어도 한 번만 씁니다. */
export function postText(card: Card): string {
  const tags = [...new Set([CONFIG.fixedHashtag, ...card.hashtags])].map((tag) => `#${tag}`).join(" ");
  const credit = card.kind === "quote" ? `${card.quote.person}, ${card.quote.source}\n원문: ${card.quote.original}` : "";
  return [card.caption, credit, tags].filter(Boolean).join("\n\n");
}

/** 성과 수집이 실패해도 게시는 계속합니다. Buffer의 갱신이 30일 뒤 멈추므로 그때까지만 조회합니다. */
export async function refreshMetrics(posts: PostRecord[], buffer: BufferClient, now: Date): Promise<PostRecord[]> {
  const oldest = now.getTime() - 31 * 24 * 60 * 60 * 1000;
  const result: PostRecord[] = [];
  for (const post of posts) {
    const due = Date.parse(post.due_at);
    if (post.mode === "draft" || due > now.getTime() || due < oldest) {
      result.push(post);
      continue;
    }
    try {
      const latest = await buffer.metrics(post.buffer_post_id);
      result.push(latest ? { ...post, metrics: latest.values, metrics_updated_at: latest.updatedAt } : post);
    } catch (error) {
      console.warn(`성과 수집 실패 (${post.publish_date}): ${error instanceof Error ? error.message : "알 수 없음"}`);
      result.push(post);
    }
  }
  return result;
}

/** 이미 예약된 날이면 null을 돌려주고 아무것도 만들지 않습니다. */
export async function publishNext(posts: PostRecord[], deps: Deps, now: Date): Promise<PostRecord | null> {
  const dueAt = nextPublishAt(now, CONFIG.publishHour);
  const publishDate = kstDate(dueAt);
  // 임시 저장은 시험용이므로, 같은 날의 실제 게시를 막지 않습니다.
  if (livePosts(posts).some((post) => post.publish_date === publishDate)) return null;

  const channel = await deps.buffer.instagramChannel(deps.channelId);
  if (channel.isQueuePaused) throw new Error("Buffer에서 이 채널이 일시 정지됨. 비상 정지로 보고 게시하지 않음");
  if (await deps.buffer.hasPostAt(channel, dueAt)) return null;

  const { topic, card, images } = await pickCard(posts, deps, dueAt);

  const cover = card.kind === "quote" ? `${card.hook} ${card.quote.person}, ${card.quote.source}` : card.hook;
  const altTexts = [cover, ...card.slides.map((slide) => slideTexts(slide).join(" "))];
  const assets: Array<{ id: string; altText: string }> = [];
  for (const [index, image] of images.entries()) {
    const id = await deps.buffer.uploadJpeg(channel, `${publishDate}-${index + 1}.jpg`, image);
    assets.push({ id, altText: altTexts[index] ?? cover });
  }
  const id = await deps.buffer.createPost({ channel, text: postText(card), assets, dueAt, draft: deps.mode === "draft" });

  return {
    publish_date: publishDate,
    due_at: dueAt.toISOString(),
    mode: deps.mode,
    kind: card.kind,
    topic,
    hook: card.hook,
    buffer_post_id: id,
    metrics: null,
    metrics_updated_at: null,
  };
}
