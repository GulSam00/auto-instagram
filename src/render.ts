import { chromium } from "playwright-core";

/** 이 카드만의 문제라서, 다음 카드로 넘어가도 된다는 뜻입니다. 브라우저 오류와 구분합니다. */
export class CardOverflowError extends Error {
  constructor() {
    super("글자가 카드에 들어가지 않음");
  }
}

/**
 * 글자가 넘치면 제목을 조금씩 줄이고, 그래도 넘치면 잘린 카드를 올리는 대신 실패시킵니다.
 * 브라우저 안에서 실행됩니다. tsx가 이름 붙은 내부 함수에 보조 코드를 넣어 깨지므로, 안에 함수를 만들지 않습니다.
 */
function fitTitle(): boolean {
  const main = document.querySelector("main");
  const heading = document.querySelector<HTMLElement>("[data-fit]");
  if (!main || !heading) return false;
  for (let size = parseFloat(heading.style.fontSize); size >= 56; size -= 4) {
    heading.style.fontSize = `${size}px`;
    if (main.scrollHeight <= main.clientHeight && main.scrollWidth <= main.clientWidth) return true;
  }
  return false;
}

export async function renderJpegs(pages: string[]): Promise<Buffer[]> {
  // GitHub 실행 환경에 이미 설치된 Chrome을 사용해 브라우저 다운로드를 생략합니다.
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
    const images: Buffer[] = [];
    for (const html of pages) {
      await page.setContent(html);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      if (!(await page.evaluate(fitTitle))) throw new CardOverflowError();
      images.push(await page.screenshot({ type: "jpeg", quality: 90 }));
    }
    return images;
  } finally {
    await browser.close();
  }
}
