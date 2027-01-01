import type { Card, Slide } from "./schema.js";

/** 검사와 대체 텍스트가 같은 글을 보도록, 한 장에 들어가는 글을 한곳에서 모읍니다. */
export function slideTexts(slide: Slide): string[] {
  switch (slide.type) {
    case "text":
      return [slide.text];
    case "chat":
      return slide.messages.map(({ text }) => text);
    case "compare":
      return slide.sides.flatMap(({ label, text }) => [label, text]);
    case "list":
      return [slide.title, ...slide.items];
    case "todo":
      return [slide.action, ...(slide.detail ? [slide.detail] : [])];
  }
}

/** 첫 장을 뺀 장들의 순서. 두 카드의 값이 같으면 구성이 같다는 뜻입니다. */
export const layoutOf = (card: Card): string => card.slides.map(({ type }) => type).join("-");
