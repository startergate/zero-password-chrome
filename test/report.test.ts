import { describe, expect, test } from 'bun:test';
import { buildReportUrl, REPORT_ISSUE_URL, reportPage } from '../src/report';

function params(url: string): Record<string, string> {
  expect(url.startsWith(`${REPORT_ISSUE_URL}?`)).toBe(true);
  return Object.fromEntries(new URL(url).searchParams);
}

describe('reportPage', () => {
  test('질의 문자열과 해시를 뺀다', () => {
    expect(reportPage('https://nid.naver.com/nidlogin.login?mode=form&token=abc#top')).toBe(
      'https://nid.naver.com/nidlogin.login',
    );
  });

  test('포트는 남긴다', () => {
    expect(reportPage('http://localhost:5174/login.html?x=1')).toBe('http://localhost:5174/login.html');
  });

  test('주소가 아니면 null', () => {
    expect(reportPage('not a url')).toBeNull();
  });
});

describe('buildReportUrl', () => {
  test('규칙 없음: 현재 호스트로 새 사이트 요청', () => {
    expect(params(buildReportUrl({ host: 'nid.naver.com', pageUrl: 'https://nid.naver.com/nidlogin.login?mode=form', match: null }))).toEqual({
      template: 'rule-request.yml',
      title: '[Rule] nid.naver.com',
      domain: 'nid.naver.com',
      type: 'Add a new site',
      page: 'https://nid.naver.com/nidlogin.login',
    });
  });

  test('규칙 있음: 매칭된 domain 과 지금 규칙 JSON 으로 변경 요청', () => {
    const rule = { length: { min: 8, max: 16 } };
    const result = params(
      buildReportUrl({ host: 'login.coupang.com', pageUrl: 'https://login.coupang.com/login/login.pang#x', match: { domain: 'www.coupang.com', rule } }),
    );
    expect(result).toEqual({
      template: 'rule-request.yml',
      title: '[Rule] www.coupang.com',
      domain: 'www.coupang.com',
      type: 'Change an existing rule',
      page: 'https://login.coupang.com/login/login.pang',
      rule: JSON.stringify(rule, null, 2),
    });
  });

  test('특수문자를 인코딩한다', () => {
    const url = buildReportUrl({ host: 'a.com', pageUrl: 'https://a.com/', match: { domain: 'a.com', rule: { forbidden: { characters: '&=#?' } } } });
    expect(url).not.toContain('&=#?');
    expect(params(url).rule).toContain('&=#?');
  });

  test('page 를 못 만들면 넣지 않는다', () => {
    expect(params(buildReportUrl({ host: 'a.com', pageUrl: 'bad', match: null }))).not.toHaveProperty('page');
  });
});
