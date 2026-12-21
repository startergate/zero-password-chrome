// 제보하기 버튼이 여는 db 저장소 규칙 요청 이슈 폼 주소를 만드는 순수 함수 (spec §6).
// 이슈 폼은 각 입력란의 id 를 쿼리로 넘기면 채워진 채로 열린다. 비밀번호 입력값은 넣지 않는다.

import type { Rule } from 'zero-password/lite';

export const REPORT_ISSUE_URL = 'https://github.com/startergate/zero-password-db/issues/new';
export const REPORT_TEMPLATE = 'rule-request.yml';

/** rule-request.yml 의 `type` 드롭다운 항목 */
export const REPORT_TYPE_NEW = 'Add a new site';
export const REPORT_TYPE_CHANGE = 'Change an existing rule';

export interface ReportInput {
  /** 현재 탭의 호스트 */
  host: string;
  /** 현재 탭의 주소 */
  pageUrl: string;
  /** 규칙 있음이면 매칭된 db 항목과 규칙, 규칙 없음이면 null */
  match: { domain: string; rule: Rule } | null;
}

/** 탭 주소에서 origin + 경로만 남긴다. 로그인 URL 에 토큰이 붙는 경우가 있어 질의 문자열과 해시는 뺀다 */
export function reportPage(url: string): string | null {
  try {
    const { origin, pathname } = new URL(url);
    if (origin === 'null') return null;
    return origin + pathname;
  } catch {
    return null;
  }
}

export function buildReportUrl({ host, pageUrl, match }: ReportInput): string {
  const domain = match?.domain ?? host;
  const params = new URLSearchParams({
    template: REPORT_TEMPLATE,
    title: `[Rule] ${domain}`,
    domain,
    type: match ? REPORT_TYPE_CHANGE : REPORT_TYPE_NEW,
  });
  const page = reportPage(pageUrl);
  if (page) params.set('page', page);
  if (match) params.set('rule', JSON.stringify(match.rule, null, 2));
  return `${REPORT_ISSUE_URL}?${params}`;
}
