import { bestHooks, checkQueue, livePosts, missingSlots, pendingCards, pickVoices, voiceOf } from "./queue.js";
import { unusedQuotes } from "./quotes.js";
import { slideTexts } from "./slides.js";
import { POSTS, QUEUE, QUOTES, readPosts, readQueue, readQuotes } from "./store.js";

/** 키 없이 실행합니다. plan: 이번에 쓸 카드 목록 / check: 재고 전체 검사 / lines: 검토할 문장만 모아 보기 */
const [posts, queue, quotes] = await Promise.all([readPosts(POSTS), readQueue(QUEUE), readQuotes(QUOTES)]);
const command = process.argv[2];

if (command === "plan") {
  const live = livePosts(posts);
  const slots = missingSlots(queue, posts);
  const voices = pickVoices(slots.length, queue.map(({ card }) => voiceOf(card.caption)));
  console.log(JSON.stringify({
    pending: pendingCards(queue, posts).length,
    write: slots.map((slot, index) => ({ ...slot, caption: voices[index] })),
    quotes: unusedQuotes(quotes, queue, live).map(({ id, topic, person, text }) => ({ id, topic, person, text })),
    avoid: [...new Set([...live, ...queue.map(({ card }) => card)].map(({ hook }) => hook))],
    best: bestHooks(live),
  }, null, 2));
} else if (command === "check") {
  const problems = checkQueue(queue, posts);
  for (const problem of problems) console.error(problem);
  console.log(`남은 카드 ${pendingCards(queue, posts).length}개, 문제 ${problems.length}개`);
  if (problems.length > 0) process.exitCode = 1;
} else if (command === "lines") {
  for (const [index, { card }] of pendingCards(queue, posts).entries()) {
    console.log([`[${index + 1}] ${card.hook}`, ...card.slides.map((slide) => slideTexts(slide).join(" / ")), `본문: ${card.caption}`].join("\n  "));
  }
} else {
  console.error("plan, check, lines 중 하나를 붙여 실행하세요.");
  process.exitCode = 1;
}
