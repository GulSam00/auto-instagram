import type { Card } from "./schema.js";

export const SAMPLES: Card[] = [
  {
    kind: "punch",
    hook: "바쁜 게 아니라 무서운 거다.",
    emphasis: "무서운 거다",
    slides: [
      { type: "text", tone: "dark", text: "해 봤는데 안 되면, 핑계가 사라진다." },
      { type: "todo", tone: "yellow", action: "오늘은 딱 10분", detail: "못해도 되는 크기로 시작하세요." },
    ],
    caption: "미룬 일은 안 보이는 데 두는데, 어디에 뒀는지는 늘 알고 있어요.",
  },
  {
    kind: "punch",
    hook: "거절 못 하는 건 착해서가 아니다.",
    emphasis: "착해서가 아니다",
    slides: [
      { type: "chat", tone: "dark", messages: [{ from: "other", text: "이것 좀 해 줄 수 있어?" }, { from: "me", text: "그럼요!" }] },
      { type: "text", tone: "dark", text: "집에 와서 혼자 화낸다." },
      { type: "todo", tone: "yellow", action: "하루만 미뤄 답하기" },
    ],
    caption: "바로 알겠다고 해 놓고 가장 오래 후회한 부탁은 뭐였나요?",
  },
];
