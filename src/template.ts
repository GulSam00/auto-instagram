import { WEEKS, type YearProgress } from "./calendar.js";
import { CONFIG } from "./config.js";
import type { Card, Slide } from "./schema.js";

const escapeHtml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const CSS = `
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1350px;overflow:hidden}
body{font-family:"Noto Sans CJK KR","Noto Sans KR",sans-serif;word-break:keep-all;overflow-wrap:anywhere;color:#141414;display:flex;flex-direction:column;padding:68px 84px 56px}
.yellow{background:#ffd21f}.dark{background:#141414;color:#f6f1e4}
.said{font-family:"Noto Serif CJK KR","Noto Serif KR",serif;font-weight:700;line-height:1.42;letter-spacing:-.035em}
.whole{white-space:nowrap}
mark{color:#ffd21f;background:linear-gradient(transparent 15%,#141414 15%,#141414 93%,transparent 93%);padding:0 .1em;margin:0 -.04em}
.todo{display:flex;align-items:center;gap:22px;font-size:44px;font-weight:900;margin:0 0 40px}.todo b{width:52px;height:52px;border:7px solid currentColor}
.chat{display:flex;flex-direction:column;gap:.5em;font-weight:700;line-height:1.35;letter-spacing:-.03em}
.chat div{max-width:82%;padding:.48em .75em;border-radius:.75em;align-self:flex-start;border-bottom-left-radius:.12em}
.chat .me{align-self:flex-end;border-radius:.75em;border-bottom-right-radius:.12em}
.dark .chat div{background:#34322d}.dark .chat .me{background:#ffd21f;color:#141414}
.yellow .chat div{background:#fff}.yellow .chat .me{background:#141414;color:#f6f1e4}
.compare{font-weight:900;line-height:1.25;letter-spacing:-.045em}
.compare div{padding:.62em 0}.compare div+div{border-top:4px solid currentColor}
.compare small{display:block;font-size:.5em;font-weight:700;letter-spacing:-.02em;margin-bottom:.45em}.dark small{color:#ffd21f}
.list{font-weight:800;line-height:1.25;letter-spacing:-.04em}
.list small{display:block;font-size:.6em;font-weight:700;letter-spacing:-.02em;margin-bottom:.7em}
.list div{padding:.42em 0;border-top:4px solid currentColor}
.struck div{border:0;padding:.28em 0}.struck span{text-decoration:line-through;text-decoration-thickness:.09em;text-decoration-color:#ffd21f;opacity:.75}
.by{font-size:40px;line-height:1.5;margin-top:64px;color:#b9b3a4}.by strong{display:block;font-size:48px;color:#ffd21f}
main{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}
h1{font-weight:900;line-height:1.24;letter-spacing:-.045em;text-wrap:balance}
p{font-weight:500;line-height:1.55;margin-top:44px;text-wrap:balance}
.weeks{display:flex;gap:6px;margin-top:40px}
.weeks i{flex:1;height:34px;border:3px solid currentColor}.weeks i.on{background:currentColor}
footer{display:flex;justify-content:space-between;align-items:flex-end;font-size:30px;font-weight:700;line-height:1.35;margin-top:24px}
.left{display:flex;align-items:center;gap:16px;font-size:32px;line-height:1.2}
.left b{font-size:116px;font-weight:900;line-height:.74;letter-spacing:-.04em;position:relative;top:-.07em}
.left span,.left strong{display:block}.left strong{font-size:40px;font-weight:900;letter-spacing:-.02em}
.now{text-align:right}.now span{display:block}`;

/** "적은 / 게", "안 / 하겠다"처럼 붙어 읽는 말이 줄 끝에서 갈라지지 않게 묶습니다. */
const keepTogether = (text: string): string =>
  text
    .replace(/ (?=(?:게|건|것|수|때|줄)[가-힣]{0,2}(?:[ ,.?!]|$))/g, "\u00a0")
    .replace(/(?<=(?:^| )(?:안|못|내)) /g, "\u00a0");

const title = (text: string, size: number) => `<h1 data-fit style="font-size:${size}px">${escapeHtml(keepTogether(text))}</h1>`;
const body = (text: string, size: number) => `<p style="font-size:${size}px">${escapeHtml(text)}</p>`;

/** 강조할 부분만 형광펜으로 칠합니다. 검사에서 hook에 들어 있는지 이미 확인한 값입니다. */
function marked(hook: string, emphasis: string): string {
  const at = hook.indexOf(emphasis);
  const part = (text: string) => escapeHtml(keepTogether(text));
  if (at < 0) return part(hook);
  // 바로 붙은 조사와 마침표까지 한 줄에 묶어, "말 / 이다"나 마침표만 다음 줄로 떨어지지 않게 합니다.
  const after = hook.slice(at + emphasis.length);
  const tail = after.match(/^\S*/)?.[0] ?? "";
  return `${part(hook.slice(0, at))}<span class="whole"><mark>${part(emphasis)}</mark>${part(tail)}</span>${part(after.slice(tail.length))}`;
}

/** 글자 크기를 한 번에 줄일 수 있게, 안쪽 크기는 모두 em으로 두고 바깥 한 곳에만 px을 줍니다. */
const fitted = (className: string, size: number, html: string) =>
  `<div data-fit class="${className}" style="font-size:${size}px">${html}</div>`;

function slideHtml(slide: Slide): string {
  const safe = (text: string) => escapeHtml(keepTogether(text));
  switch (slide.type) {
    case "text":
      return title(slide.text, 104);
    case "chat":
      return fitted("chat", 64, slide.messages.map(({ from, text }) => `<div class="${from}">${safe(text)}</div>`).join(""));
    case "compare":
      return fitted("compare", 100, slide.sides.map(({ label, text }) => `<div><small>${safe(label)}</small>${safe(text)}</div>`).join(""));
    case "list":
      return fitted(
        slide.struck ? "list struck" : "list", 84,
        `<small>${safe(slide.title)}</small>${slide.items.map((item) => `<div><span>${safe(item)}</span></div>`).join("")}`,
      );
    case "todo":
      return `<div class="todo"><b></b>오늘 할 일</div>${title(slide.action, 112)}${slide.detail ? body(slide.detail, 50) : ""}`;
  }
}

/** 첫 장은 피드에 보이는 얼굴이라 형식마다 고정합니다: 명언은 검정, 팩폭은 노랑. */
function cover(card: Card): { tone: Slide["tone"]; html: string } {
  if (card.kind === "punch") {
    return { tone: "yellow", html: `<h1 data-fit style="font-size:136px">${marked(card.hook, card.emphasis)}</h1>` };
  }
  const { person, about, source } = card.quote;
  // 명언은 문장마다 줄을 바꿔 원문의 호흡을 살립니다.
  const said = escapeHtml(keepTogether(card.hook)).replaceAll(". ", ".<br>");
  return {
    tone: "dark",
    html: `<h1 data-fit class="said" style="font-size:82px">${said}</h1>
<p class="by"><strong>${escapeHtml(person)}</strong>${escapeHtml(about)}<br>${escapeHtml(source)}</p>`,
  };
}

export function renderHtml(card: Card, progress: YearProgress): string[] {
  const ticks = Array.from({ length: WEEKS }, (_, i) =>
    i < progress.week ? '<i class="on"></i>' : "<i></i>",
  ).join("");
  return [cover(card), ...card.slides.map((slide) => ({ tone: slide.tone, html: slideHtml(slide) }))].map(
    ({ tone, html }) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head>
<body class="${tone}"><main>${html}</main><div class="weeks">${ticks}</div>
<footer><div class="left"><b>${progress.remaining}</b><div><span>${progress.year + 1}년까지</span><strong>주 남음</strong></div></div>
<div class="now"><span>${progress.year}년의 ${progress.week}주</span><span>${escapeHtml(CONFIG.channelName)}</span></div></footer></body></html>`,
  );
}
