import type { Card } from "./schema.js";

export const SAMPLES: Card[] = [
  {
    kind: "punch",
    hook: "바쁜 게 아니라 무서운 거다.",
    reason: "해 봤는데 안 되면 “아직 안 해서”라는 핑계가 사라지니까.",
    action: "오늘은 딱 10분.",
    action_detail: "잘하려고 하지 말고, 못해도 되는 크기로 시작하세요.",
    caption: "미루고 있는 일 하나를 떠올려 보세요. 그 일의 첫 10분만 오늘 해 보세요.",
    hashtags: ["자기계발", "미루기"],
  },
  {
    kind: "checklist",
    hook: "1년 뒤에도 제자리인 사람의 말버릇 5",
    question: "나는 몇 개나 쓸까?",
    items: ["내일부터 할게", "준비되면 할게", "여유 생기면 할게", "남들도 다 그래", "난 원래 이래"],
    action_detail: "3개 이상이면 오늘 하나만 “지금 10분”으로 바꿔 보세요.",
    caption: "몇 개나 해당하나요? 저장해 두고 한 달 뒤에 다시 세어 보세요.",
    hashtags: ["자기계발", "습관"],
  },
];
