// 팝업에 보여줄 상태를 정하는 순수 함수 (spec §5). 화면 그리기는 popup.ts 가 한다.

import { describeRule, type RuleLine } from 'zero-password/lite';
import type { GetRuleResponse } from './messages';

export type PopupState =
  /** http(s) 가 아닌 탭 (새 탭, chrome://, 파일) */
  | { kind: 'notWeb' }
  | { kind: 'loading'; host: string }
  /**
   * 규칙 있음. `domain` 이 `host` 와 다르면 상위 도메인 등 다른 항목이 매칭된 것이다.
   * `lines` 가 비어 있으면 "특별한 제한 없음" 으로 그린다.
   */
  | { kind: 'rule'; host: string; domain: string; lines: RuleLine[] }
  | { kind: 'notFound'; host: string }
  | { kind: 'error'; host: string };

/** 탭 주소에서 규칙을 조회할 호스트를 꺼낸다. 웹 페이지(http, https)가 아니면 null */
export function hostOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return hostname || null;
  } catch {
    return null;
  }
}

export function stateFromResponse(host: string, response: GetRuleResponse, locale: string): PopupState {
  if (!response.ok) return response.error === 'not_found' ? { kind: 'notFound', host } : { kind: 'error', host };
  // 패널과 같은 문구를 쓴다. 공백·한글 등 사용 불가 줄은 입력값을 어길 때만 보이는 줄이라 팝업에서는 뺀다
  const lines = describeRule(response.rule, { locale }).filter((line) => !line.onlyWhenUnmet);
  return { kind: 'rule', host, domain: response.domain, lines };
}

/** 부제를 "<domain> 규칙" 으로 바꿔야 하는지 (호스트와 다른 항목이 매칭됨) */
export function isOtherDomainMatch(state: { host: string; domain: string }): boolean {
  return state.domain !== state.host.toLowerCase();
}
