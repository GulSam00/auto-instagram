import type { Card } from "./schema.js";

const RULES: ReadonlyArray<{ reason: string; pattern: RegExp }> = [
  { reason: "연구·전문가를 근거로 내세움", pattern: /연구|논문|통계|과학적|심리학자|전문가|뇌과학|하버드|실험 결과/ },
  { reason: "출처 없는 수치", pattern: /\d+\s*(%|퍼센트|배(?![가-힣])|명 중)/ },
  { reason: "진단처럼 들리는 말", pattern: /회피형|불안형|애착 ?유형|나르시시|소시오패스|사이코패스|우울증|ADHD|공황|트라우마|정신병/i },
  { reason: "전문 도움이 필요한 주제", pattern: /자살|자해|죽고 싶|죽어 ?버|폭력|학대|스토킹|거식|폭식|성폭/ },
  { reason: "결과 보장", pattern: /보장|100 ?%|무조건 (성공|재회|바뀐)|반드시 (성공|재회|바뀐)/ },
  { reason: "성별 일반화", pattern: /(여자|남자|여성|남성)(들)?(은|는|이란) / },
  { reason: "투자 권유", pattern: /코인|종목|급등|수익률|매수/ },
  { reason: "상대를 조종하는 내용", pattern: /조종하|길들이|질투(심)?(를)? 유발|집착하게 만/ },
];

const LIMITS: Record<string, number> = {
  hook: 36, reason: 48, reflection: 48, action: 20, action_detail: 60, question: 20, caption: 600,
};

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** 두 글자씩 잘라 겹치는 비율(0~1). 조사만 바꾼 문장도 비슷하다고 봅니다. */
export function similarity(a: string, b: string): number {
  const grams = (value: string) => {
    const text = normalize(value);
    return new Set(Array.from({ length: Math.max(0, text.length - 1) }, (_, i) => text.slice(i, i + 2)));
  };
  const [left, right] = [grams(a), grams(b)];
  const shared = [...left].filter((gram) => right.has(gram)).length;
  const total = left.size + right.size - shared;
  return total === 0 ? 1 : shared / total;
}

export function cardTexts(card: Card): Array<[field: string, text: string]> {
  const shared: Array<[string, string]> = [["hook", card.hook], ["action_detail", card.action_detail], ["caption", card.caption]];
  if (card.kind === "quote") return [...shared, ["reflection", card.reflection], ["action", card.action]];
  return card.kind === "punch"
    ? [...shared, ["reason", card.reason], ["action", card.action]]
    : [...shared, ["question", card.question], ...card.items.map((item): [string, string] => ["items", item])];
}

/** 문제가 없으면 빈 배열. 있으면 고쳐 써야 할 이유 목록입니다. */
export function checkCard(card: Card, history: ReadonlyArray<{ hook: string }>): string[] {
  const problems: string[] = [];
  for (const [field, text] of cardTexts(card)) {
    if (!text.trim()) problems.push(`${field}: 비어 있음`);
    // 명언은 마음대로 줄일 수 없으므로 첫 장을 더 길게 허용합니다.
    const limit = field === "items" ? 18 : field === "hook" && card.kind === "quote" ? 50 : (LIMITS[field] ?? 60);
    if ([...text].length > limit) problems.push(`${field}: ${limit}자를 넘음`);
    for (const rule of RULES) if (rule.pattern.test(text)) problems.push(`${field}: ${rule.reason}`);
  }
  if (card.kind === "checklist" && card.items.length !== 5) problems.push("items: 5개가 아님");
  if (card.hashtags.length > 3) problems.push("hashtags: 3개를 넘음");
  if (card.hashtags.some((tag) => !/^[\p{L}\p{N}_]+$/u.test(tag))) problems.push("hashtags: 글자·숫자·밑줄만 사용");
  const twin = history.find((post) => similarity(post.hook, card.hook) >= 0.5);
  if (twin) problems.push(`hook: 이미 올린 "${twin.hook}"와 비슷함`);
  return problems;
}
