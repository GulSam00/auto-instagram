import { WEEKS, type YearProgress } from "./calendar.js";
import { CONFIG } from "./config.js";
import type { Card } from "./schema.js";

const escapeHtml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const CSS = `
*{box-sizing:border-box;margin:0}
html,body{width:1080px;height:1350px;overflow:hidden}
body{font-family:"Noto Sans CJK KR","Noto Sans KR",sans-serif;word-break:keep-all;overflow-wrap:anywhere;color:#141414;display:flex;flex-direction:column;padding:68px 84px 56px}
.punch{background:#ffd21f}.checklist{background:#fff}
main{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}
h1{font-weight:900;line-height:1.24;letter-spacing:-.045em;text-wrap:balance}
p{font-weight:500;line-height:1.55;margin-top:44px;text-wrap:balance}
ol{list-style:none;padding:0;margin-top:40px}
li{font-size:60px;font-weight:700;padding:24px 0;border-top:3px solid #141414;letter-spacing:-.03em}
.weeks{display:flex;gap:6px;margin-top:40px}
.weeks i{flex:1;height:34px;border:3px solid #141414}.weeks i.on{background:#141414}
footer{display:flex;justify-content:space-between;align-items:flex-end;font-size:30px;font-weight:700;line-height:1.35;margin-top:24px}
.left{display:flex;align-items:center;gap:16px;font-size:32px;line-height:1.2}
.left b{font-size:116px;font-weight:900;line-height:.74;letter-spacing:-.04em;position:relative;top:-.07em}
.left span,.left strong{display:block}.left strong{font-size:40px;font-weight:900;letter-spacing:-.02em}
.now{text-align:right}.now span{display:block}`;

const title = (text: string, size: number) => `<h1 data-fit style="font-size:${size}px">${escapeHtml(text)}</h1>`;
const body = (text: string, size: number) => `<p style="font-size:${size}px">${escapeHtml(text)}</p>`;

function slides(card: Card): string[] {
  return card.kind === "punch"
    ? [title(card.hook, 136), title(card.reason, 104), title(card.action, 112) + body(card.action_detail, 50)]
    : [
        title(card.hook, 120),
        `${title(card.question, 72)}<ol>${card.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>${body(card.action_detail, 42)}`,
      ];
}

export function renderHtml(card: Card, progress: YearProgress): string[] {
  const ticks = Array.from({ length: WEEKS }, (_, i) =>
    i < progress.week ? '<i class="on"></i>' : "<i></i>",
  ).join("");
  return slides(card).map(
    (content) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>${CSS}</style></head>
<body class="${card.kind}"><main>${content}</main><div class="weeks">${ticks}</div>
<footer><div class="left"><b>${progress.remaining}</b><div><span>${progress.year + 1}년까지</span><strong>주 남음</strong></div></div>
<div class="now"><span>${progress.year}년의 ${progress.week}주</span><span>${escapeHtml(CONFIG.channelName)}</span></div></footer></body></html>`,
  );
}
