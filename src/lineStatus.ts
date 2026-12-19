// 입력 중 규칙 줄마다의 충족 상태와 입력란 로고 색을 정하는 순수 함수. DOM 에 의존하지 않는다 (spec §4.4, §4.5).
// 입력값 자체는 받지 않고, checkPassword 결과(위반 코드)와 비었는지 여부만 받는다.

import type { RuleLine, RuleViolation } from 'zero-password/lite';

/** 아이디 칸 상태 (idField.ts). found 면 값이 있다 */
export type IdFieldState = 'found' | 'missing' | 'empty';

/**
 * 줄 상태.
 * - empty: 비밀번호가 비어 판정하지 않음 (회색 빈 원)
 * - met: 충족 (초록 체크, 흐린 문구)
 * - unmet: 미충족 (빨간 X, 빨간 문구)
 * - unchecked: 아이디 칸을 못 찾았거나 비어 있어 `forbidden.id` 줄을 판정하지 않음 (회색 빈 원 + 이유)
 */
export type LineState = 'empty' | 'met' | 'unmet' | 'unchecked';

/** unchecked 줄의 이유. 아이디 칸을 못 찾음 / 아이디 칸이 비어 있음 */
export type UncheckedReason = 'idMissing' | 'idEmpty';

/** 입력란 오른쪽 로고 색. default 는 입력란 글자색 */
export type LogoState = 'default' | 'met' | 'unmet';

export interface LineStatus {
  state: LineState;
  /** state 가 unchecked 일 때만 있다 */
  reason?: UncheckedReason;
  /** 패널에 그릴지. `onlyWhenUnmet` 줄은 미충족일 때만 보인다 */
  shown: boolean;
}

export interface LineStatusResult {
  /** `lines` 와 같은 순서·길이 */
  lines: LineStatus[];
  logo: LogoState;
}

export interface LineStatusOptions {
  /** 비밀번호 입력값이 비었는지 */
  passwordEmpty: boolean;
  /** 아이디 칸 상태 */
  id: IdFieldState;
}

function isIdLine(line: RuleLine): boolean {
  return line.violations.includes('forbidden.id');
}

function lineStatus(line: RuleLine, violated: Set<RuleViolation>, options: LineStatusOptions): LineStatus {
  if (options.passwordEmpty) return { state: 'empty', shown: !line.onlyWhenUnmet };
  if (isIdLine(line) && options.id !== 'found') {
    return { state: 'unchecked', reason: options.id === 'missing' ? 'idMissing' : 'idEmpty', shown: !line.onlyWhenUnmet };
  }
  const unmet = line.violations.some((violation) => violated.has(violation));
  return { state: unmet ? 'unmet' : 'met', shown: unmet || !line.onlyWhenUnmet };
}

/**
 * 규칙 줄마다 상태를 정하고 로고 색을 함께 계산한다.
 * 로고는 보이는 줄 중 미충족이 하나라도 있으면 unmet, 판정한 줄이 모두 충족이면 met,
 * 판정한 줄이 없으면(비밀번호가 비었거나 unchecked 줄뿐) default 다. unchecked 줄은 충족으로 치지 않는다.
 */
export function lineStatuses(
  lines: RuleLine[],
  violations: RuleViolation[],
  options: LineStatusOptions,
): LineStatusResult {
  const violated = new Set(violations);
  const statuses = lines.map((line) => lineStatus(line, violated, options));
  const judged = statuses.filter((status) => status.shown && (status.state === 'met' || status.state === 'unmet'));
  let logo: LogoState = 'default';
  if (judged.some((status) => status.state === 'unmet')) logo = 'unmet';
  else if (judged.length > 0) logo = 'met';
  return { lines: statuses, logo };
}
