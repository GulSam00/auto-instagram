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
    caption: "미루고 있는 일 하나를 떠올려 보세요. 그 일의 첫 10분만 오늘 해 보세요.",
    hashtags: ["자기계발", "미루기"],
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
    caption: "바로 알겠다고 한 부탁 중에 후회한 것이 있나요? 답을 하루만 늦춰 보세요.",
    hashtags: ["인간관계", "거절"],
  },
];
