import { cardTexts } from "./check.js";
import type { BufferClient } from "./buffer.js";
import { kstDate, nextPublishAt, yearProgress } from "./calendar.js";
import { CONFIG, KINDS, TOPICS } from "./config.js";
import type { Card, Kind, PostRecord, Topic } from "./schema.js";
import { renderHtml } from "./template.js";

export interface Deps {
  buffer: BufferClient;
  channelId: string;
  mode: PostRecord["mode"];
  generate: (kind: Kind, topic: Topic, history: PostRecord[]) => Promise<Card>;
  render: (pages: string[]) => Promise<Buffer[]>;
}

/** 형식 2개와 소재 3개를 각각 돌려서 6번마다 모든 조합이 한 번씩 나옵니다. */
export function nextPlan(count: number): { kind: Kind; topic: Topic } {
  return { kind: KINDS[count % KINDS.length] ?? "punch", topic: TOPICS[count % TOPICS.length] ?? "자기계발" };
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
  const live = posts.filter((post) => post.mode === "publish");
  if (live.some((post) => post.publish_date === publishDate)) return null;

  const channel = await deps.buffer.instagramChannel(deps.channelId);
  if (channel.isQueuePaused) throw new Error("Buffer에서 이 채널이 일시 정지됨. 비상 정지로 보고 게시하지 않음");
  if (await deps.buffer.hasPostAt(channel, dueAt)) return null;

  const { kind, topic } = nextPlan(deps.mode === "publish" ? live.length : posts.length);
  const card = await deps.generate(kind, topic, posts);
  const images = await deps.render(renderHtml(card, yearProgress(dueAt)));

  const spoken = cardTexts(card).filter(([field]) => field !== "caption").map(([, text]) => text).join(" ");
  const assets: Array<{ id: string; altText: string }> = [];
  for (const [index, image] of images.entries()) {
    const id = await deps.buffer.uploadJpeg(channel, `${publishDate}-${index + 1}.jpg`, image);
    assets.push({ id, altText: index === 0 ? card.hook : spoken });
  }
  const text = [card.caption, card.hashtags.map((tag) => `#${tag}`).join(" ")].filter(Boolean).join("\n\n");
  const id = await deps.buffer.createPost({ channel, text, assets, dueAt, draft: deps.mode === "draft" });

  return {
    publish_date: publishDate,
    due_at: dueAt.toISOString(),
    mode: deps.mode,
    kind,
    topic,
    hook: card.hook,
    buffer_post_id: id,
    metrics: null,
    metrics_updated_at: null,
  };
}
