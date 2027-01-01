import { mkdir, writeFile } from "node:fs/promises";
import { nextPublishAt, yearProgress } from "./calendar.js";
import { CONFIG } from "./config.js";
import { renderJpegs } from "./render.js";
import { SAMPLES } from "./samples.js";
import { pendingCards } from "./queue.js";
import { POSTS, QUEUE, readPosts, readQueue } from "./store.js";
import { renderHtml } from "./template.js";

/** 키 없이 시안과 남은 재고의 카드를 그립니다. 날짜를 주면 그날의 눈금으로 그립니다: pnpm preview 2027-07-01 */
const at = process.argv[2] ? new Date(`${process.argv[2]}T12:00:00+09:00`) : nextPublishAt(new Date(), CONFIG.publishHour);
if (Number.isNaN(at.getTime())) throw new Error("날짜는 2027-07-01 형식으로 쓰세요.");
await mkdir("out", { recursive: true });
const pending = pendingCards(await readQueue(QUEUE), await readPosts(POSTS)).map(({ card }) => card);
for (const [number, card] of [...SAMPLES, ...pending].entries()) {
  const name = `${number < SAMPLES.length ? "sample" : "queue"}-${String(number < SAMPLES.length ? number + 1 : number - SAMPLES.length + 1).padStart(2, "0")}-${card.kind}`;
  for (const [index, image] of (await renderJpegs(renderHtml(card, yearProgress(at)))).entries()) {
    await writeFile(`out/${name}-${index + 1}.jpg`, image);
  }
}
console.log("out 폴더에 저장함");
