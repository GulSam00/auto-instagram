const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKS = 52;

/** GitHub 서버는 UTC로 돌기 때문에, 한국 날짜는 항상 이 함수로 구합니다. */
export const kstDate = (at: Date): string =>
  new Date(at.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);

/** 오늘 게시 시각이 30분 이상 남았으면 오늘, 아니면 내일로 잡습니다. */
export function nextPublishAt(now: Date, hour: number): Date {
  const today = Date.parse(`${kstDate(now)}T00:00:00Z`) - KST_OFFSET_MS + hour * 60 * 60 * 1000;
  const margin = 30 * 60 * 1000;
  return new Date(today - now.getTime() >= margin ? today : today + DAY_MS);
}

export interface YearProgress {
  year: number;
  week: number;
  /** 이번 주를 포함해 다음 해 1월 1일까지 남은 주. 1주째는 52, 52주째는 1입니다. */
  remaining: number;
}

/** 1월 1일부터 7일씩 셉니다. 1년은 52주하고 하루(윤년 이틀)라서 남는 날은 52주째에 넣습니다. */
export function yearProgress(publishAt: Date): YearProgress {
  const date = kstDate(publishAt);
  const year = Number(date.slice(0, 4));
  const dayIndex = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(year, 0, 1)) / DAY_MS);
  const week = Math.min(WEEKS, Math.floor(dayIndex / 7) + 1);
  return { year, week, remaining: WEEKS - week + 1 };
}
