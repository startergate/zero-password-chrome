// 비밀번호 칸과 같은 폼의 아이디 칸을 찾는다 (spec §4.4 아이디 검사).
// 고르는 순서는 DOM 에 의존하지 않는 pickIdField 에 두고, findIdField 는 DOM 에서 후보를 모아 넘긴다.
// 아이디 값은 이 모듈 밖으로 돌려줄 뿐 어디에도 보내거나 저장하지 않는다. 이전 화면에서 입력한 아이디는 읽지 않는다.

import type { IdFieldState } from './lineStatus';

/** 아이디 칸 후보. 비밀번호 칸 앞에 있는 보이는 텍스트 입력란을 문서 순서대로 넘긴다 */
export interface IdFieldCandidate {
  /** autocomplete 속성 (소문자) */
  autocomplete: string;
  /** type 속성 (소문자, 없으면 text) */
  type: string;
  name: string;
  id: string;
  placeholder: string;
}

/** 아이디 칸으로 볼 입력란 type */
const TEXT_TYPES = new Set(['text', 'email', 'tel', 'number']);

const ID_KEYWORDS = ['id', 'user', 'email', '아이디', '이메일'];

/**
 * 후보 중 아이디 칸의 위치를 고른다. 없으면 -1.
 * 순서: autocomplete username/email → type=email → name·id·placeholder 에 아이디 단서 → 비밀번호 칸 바로 앞 칸.
 * 같은 단계에 여럿이면 비밀번호 칸에 가까운(뒤쪽) 칸을 고른다.
 */
export function pickIdField(candidates: IdFieldCandidate[]): number {
  const steps: ((candidate: IdFieldCandidate) => boolean)[] = [
    (c) => c.autocomplete.split(/\s+/).some((token) => token === 'username' || token === 'email'),
    (c) => c.type === 'email',
    (c) => {
      const text = [c.name, c.id, c.placeholder].join(' ').toLowerCase();
      return ID_KEYWORDS.some((keyword) => text.includes(keyword));
    },
  ];
  for (const step of steps) {
    for (let i = candidates.length - 1; i >= 0; i--) {
      if (step(candidates[i])) return i;
    }
  }
  return candidates.length - 1;
}

/** 아이디 칸 값으로 상태를 정한다. 앞뒤 공백만 있으면 비어 있는 것으로 본다 */
export function idFieldState(value: string | null): { state: IdFieldState; value: string } {
  if (value === null) return { state: 'missing', value: '' };
  const trimmed = value.trim();
  return { state: trimmed ? 'found' : 'empty', value: trimmed };
}

// form 태그가 없는 SPA 화면도 있어서, 비밀번호 칸을 감싸는 가까운 묶음을 폼으로 본다 (spec §3, detection 과 같은 기준)
export function findFormContainer(input: HTMLInputElement): ParentNode {
  return input.form ?? input.closest('form, [role="form"], dialog, [role="dialog"], main') ?? document.body;
}

export function isVisibleInput(input: HTMLInputElement): boolean {
  return input.getClientRects().length > 0 && getComputedStyle(input).visibility !== 'hidden';
}

function inputType(input: HTMLInputElement): string {
  return (input.getAttribute('type') ?? 'text').toLowerCase() || 'text';
}

export interface IdField {
  state: IdFieldState;
  /** 아이디 칸. 못 찾았으면 null */
  input: HTMLInputElement | null;
  /** 앞뒤 공백을 뺀 아이디 값. found 가 아니면 빈 문자열 */
  value: string;
}

/** 비밀번호 칸과 같은 폼에서 그 칸 앞에 있는 아이디 칸을 찾는다 */
export function findIdField(passwordInput: HTMLInputElement): IdField {
  const container = findFormContainer(passwordInput);
  const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input')).filter(
    (input) =>
      input !== passwordInput &&
      TEXT_TYPES.has(inputType(input)) &&
      !input.disabled &&
      // 비밀번호 칸보다 앞에 있는 칸만
      (input.compareDocumentPosition(passwordInput) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
      isVisibleInput(input),
  );
  const index = pickIdField(
    inputs.map((input) => ({
      autocomplete: input.autocomplete.toLowerCase(),
      type: inputType(input),
      name: input.name,
      id: input.id,
      placeholder: input.placeholder,
    })),
  );
  const input = index >= 0 ? inputs[index] : null;
  return { input, ...idFieldState(input ? input.value : null) };
}
