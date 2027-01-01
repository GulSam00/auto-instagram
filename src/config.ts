export const CONFIG = {
  /** 카드 오른쪽 아래에 표시할 이름 */
  channelName: "52주",
  /** 한국 시간 기준 게시 시각 */
  publishHour: 20,
  model: "claude-haiku-5-5",
  /** 검사에 걸리면 이유를 알려 주고 다시 쓰게 하는 횟수. 모두 실패하면 그날은 게시하지 않습니다. */
  maxAttempts: 3,
  /**
   * 인스타그램 'AI 생성' 표시. 글자 카드는 사진으로 오인될 수 없어 기본값은 false입니다.
   * 사진처럼 보이는 AI 이미지를 쓰게 되면 반드시 true로 바꾸세요.
   */
  discloseAi: false,
} as const;

export const KINDS = ["punch", "checklist"] as const;
export const TOPICS = ["자기계발", "심리", "연애"] as const;
