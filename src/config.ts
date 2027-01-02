export const CONFIG = {
  /** 카드 오른쪽 아래에 표시할 이름 */
  channelName: "52 Weeks",
  /** 모든 게시물에 똑같이 붙는 해시태그. 카드마다 따로 쓰지 않습니다. year는 게시일의 연도입니다. */
  hashtags: (year: number) => ["52주", `${year}년`, "자기계발"],
  /** 한국 시간 기준 게시 시각 */
  publishHour: 20,
  /** 매주 채워 둘 카드 수. 2주분이라 주간 작성이 한 번 빠져도 게시가 이어집니다. */
  queueTarget: 14,
  /** 이보다 적게 남으면 매일 알림에 경고를 붙입니다. */
  queueLow: 7,
  /**
   * 인스타그램 'AI 생성' 표시. 글자 카드는 사진으로 오인될 수 없어 기본값은 false입니다.
   * 사진처럼 보이는 AI 이미지를 쓰게 되면 반드시 true로 바꾸세요.
   */
  discloseAi: false,
} as const;

export const KINDS = ["quote", "punch"] as const;
export const TOPICS = ["자기계발", "인간관계"] as const;
