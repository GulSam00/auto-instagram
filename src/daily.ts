import { appendFile } from "node:fs/promises";
import { z } from "zod";
import { BufferClient } from "./buffer.js";
import { CONFIG } from "./config.js";
import { publishNext, refreshMetrics } from "./pipeline.js";
import { pendingCards } from "./queue.js";
import { renderJpegs } from "./render.js";
import { POSTS, QUEUE, readPosts, readQueue, writePosts } from "./store.js";

const EnvSchema = z.object({
  BUFFER_API_KEY: z.string().min(1, "BUFFER_API_KEY가 없음"),
  BUFFER_CHANNEL_ID: z.string().min(1, "BUFFER_CHANNEL_ID가 없음"),
  POST_MODE: z.enum(["draft", "publish"]).default("draft"),
  GITHUB_OUTPUT: z.string().optional(),
});

async function main(): Promise<void> {
  const env = EnvSchema.safeParse({ ...process.env, POST_MODE: process.env.POST_MODE || undefined });
  if (!env.success) throw new Error(`환경 변수 확인 필요: ${env.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  const now = new Date();
  const buffer = new BufferClient(env.data.BUFFER_API_KEY);

  const posts = await refreshMetrics(await readPosts(POSTS), buffer, now);
  await writePosts(POSTS, posts);

  const queue = await readQueue(QUEUE);
  const record = await publishNext(
    posts,
    { buffer, channelId: env.data.BUFFER_CHANNEL_ID, mode: env.data.POST_MODE, queue, render: renderJpegs },
    now,
  );
  if (!record) {
    console.log("이미 예약된 게시물이 있어 새로 만들지 않음");
    return;
  }
  const updated = [...posts, record];
  await writePosts(POSTS, updated);
  const left = pendingCards(queue, updated).length;
  const label = record.mode === "draft" ? "임시 저장" : "예약";
  console.log(`${label}: ${record.publish_date} "${record.hook}", 남은 카드 ${left}개`);
  if (env.data.GITHUB_OUTPUT) {
    const hook = record.hook.replace(/\s+/g, " ");
    const stock = `남은 카드 ${left}개${left < CONFIG.queueLow ? " (부족: 주간 작성이 빠졌는지 확인하세요)" : ""}`;
    await appendFile(env.data.GITHUB_OUTPUT, `date=${record.publish_date}\nlabel=${label}\nhook=${hook}\nstock=${stock}\n`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "알 수 없는 오류");
  process.exitCode = 1;
});
