import { describe, expect, test } from 'bun:test';
import { isValidApiBaseUrl } from '../src/devSettings';
import { isDevClearCacheRequest, isDevSetApiBaseUrlRequest, isGetRuleRequest } from '../src/messages';
import { createLatestRequest, hostOf, isOtherDomainMatch, stateFromResponse } from '../src/popupState';
import { clearRuleCache, createRuleStorage } from '../src/ruleStorage';
import { createFakeStorageArea } from './fakeStorage';

describe('hostOf', () => {
  test('http(s) 탭의 호스트를 꺼낸다', () => {
    expect(hostOf('https://nid.naver.com/nidlogin.login?mode=form')).toBe('nid.naver.com');
    expect(hostOf('http://localhost:5174/login.html')).toBe('localhost');
  });

  test('웹 페이지가 아니면 null', () => {
    for (const url of [undefined, '', 'chrome://newtab/', 'chrome-extension://abc/popup.html', 'file:///tmp/a.html', 'about:blank', 'not a url']) {
      expect(hostOf(url)).toBeNull();
    }
  });
});

describe('stateFromResponse', () => {
  const rule = { length: { min: 8, max: 16 }, number: { allow: true, require: true } };

  test('규칙 있음: db 문구로 줄을 만들고 공백 등 사용 불가 줄은 뺀다', () => {
    const state = stateFromResponse('nid.naver.com', { ok: true, domain: 'nid.naver.com', rule }, 'ko-KR');
    expect(state.kind).toBe('rule');
    if (state.kind !== 'rule') return;
    expect(state.lines.map((line) => line.text)).toEqual(['8~16자', '숫자 포함']);
    expect(isOtherDomainMatch(state)).toBe(false);
  });

  test('영어·한국어가 아니면 영어 문구', () => {
    const state = stateFromResponse('nid.naver.com', { ok: true, domain: 'nid.naver.com', rule }, 'ja');
    expect(state.kind === 'rule' && state.lines[0].text).toBe('8–16 characters');
  });

  test('다른 항목이 매칭되면 표시한다', () => {
    const state = stateFromResponse('login.coupang.com', { ok: true, domain: 'www.coupang.com', rule }, 'ko');
    expect(state.kind === 'rule' && isOtherDomainMatch(state)).toBe(true);
  });

  test('제한이 없는 규칙은 줄이 없다 ("특별한 제한 없음")', () => {
    const state = stateFromResponse('a.com', { ok: true, domain: 'a.com', rule: {} }, 'ko');
    expect(state).toEqual({ kind: 'rule', host: 'a.com', domain: 'a.com', rule: {}, lines: [] });
  });

  test('규칙 없음과 조회 실패', () => {
    expect(stateFromResponse('a.com', { ok: false, error: 'not_found' }, 'ko')).toEqual({ kind: 'notFound', host: 'a.com' });
    expect(stateFromResponse('a.com', { ok: false, error: 'network' }, 'ko')).toEqual({ kind: 'error', host: 'a.com' });
  });
});

describe('ruleStorage', () => {
  test('chrome 이 정한 접두사로 저장하고 규칙 캐시만 지운다', async () => {
    const area = createFakeStorageArea({ devApiBaseUrl: 'http://localhost:3000', hiddenSites: ['a.com'] });
    const storage = createRuleStorage(area);
    const cached = { match: null, fetchedAt: 1 };
    await storage.set('a.com', cached);
    expect(await storage.get('a.com')).toEqual(cached);
    expect(area.items['ruleCache:a.com']).toEqual(cached);
    await clearRuleCache(area);
    expect(area.items).toEqual({ devApiBaseUrl: 'http://localhost:3000', hiddenSites: ['a.com'] });
    expect(await storage.get('a.com')).toBeUndefined();
  });
});

describe('메시지', () => {
  test('형식이 맞는 메시지만 받는다', () => {
    expect(isGetRuleRequest({ type: 'getRule', hostname: 'a.com' })).toBe(true);
    expect(isGetRuleRequest({ type: 'getRule' })).toBe(false);
    expect(isDevSetApiBaseUrlRequest({ type: 'devSetApiBaseUrl', url: '' })).toBe(true);
    expect(isDevSetApiBaseUrlRequest({ type: 'devSetApiBaseUrl' })).toBe(false);
    expect(isDevClearCacheRequest({ type: 'devClearCache' })).toBe(true);
    expect(isDevClearCacheRequest(null)).toBe(false);
  });
});

test('API 주소는 http(s) 주소이거나 빈 값', () => {
  expect(isValidApiBaseUrl('http://localhost:3000')).toBe(true);
  expect(isValidApiBaseUrl(' https://0password.startergate.dev ')).toBe(true);
  expect(isValidApiBaseUrl('')).toBe(true);
  expect(isValidApiBaseUrl('localhost:3000')).toBe(false);
  expect(isValidApiBaseUrl('ftp://a.com')).toBe(false);
});

test('늦게 끝난 이전 요청은 결과를 쓰지 않는다', () => {
  const latest = createLatestRequest();
  const first = latest.begin();
  expect(first()).toBe(true);
  const second = latest.begin();
  expect(first()).toBe(false);
  expect(second()).toBe(true);
});
