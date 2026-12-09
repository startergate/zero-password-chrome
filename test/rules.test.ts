import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { createFakeStorageArea, FakeStorageArea } from './fakeStorage';

// rules.ts 가 만드는 lite 클라이언트가 가짜 fetch 를 쓰게 바꾼다. 저장소는 가짜 chrome.storage.local 이다.
const lite = await import('zero-password/lite');
// mock.module 은 이미 불러온 모듈도 바꾸므로 진짜 함수를 먼저 잡아 둔다
const { createLiteClient: realCreateLiteClient } = lite;

let respond: (url: string) => Response | Promise<Response>;
let calls: string[];
let area: FakeStorageArea;

const fakeFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  calls.push(url);
  return respond(url);
}) as typeof fetch;

mock.module('zero-password/lite', () => ({
  ...lite,
  createLiteClient: (options: Parameters<typeof realCreateLiteClient>[0]) => realCreateLiteClient({ ...options, fetch: fakeFetch }),
}));

// 테스트마다 새 저장소를 쓰도록 chrome.storage.local 을 바꿔 끼운다
(globalThis as { chrome?: unknown }).chrome = {
  storage: {
    get local() {
      return area;
    },
  },
};

const { clearCache, lookupRule, setApiBaseUrl } = await import('../src/rules');

const daumRule = { length: { min: 8, max: 32 } };

beforeEach(async () => {
  calls = [];
  area = createFakeStorageArea();
  // 앞 테스트에서 만든 클라이언트(저장소·주소)를 버린다
  await setApiBaseUrl('');
});

describe('lookupRule', () => {
  test('규칙이 있으면 매칭된 도메인과 규칙을 돌려준다', async () => {
    respond = () => Response.json({ domain: 'daum.net', rule: daumRule });
    expect(await lookupRule('logins.daum.net')).toEqual({ ok: true, domain: 'daum.net', rule: daumRule });
    expect(calls).toEqual(['https://0password.startergate.dev/api/logins.daum.net']);
  });

  test('404 는 not_found 이고 캐시되어 다시 요청하지 않는다', async () => {
    respond = () => new Response('not found', { status: 404 });
    expect(await lookupRule('example.org')).toEqual({ ok: false, error: 'not_found' });
    expect(await lookupRule('example.org')).toEqual({ ok: false, error: 'not_found' });
    expect(calls.length).toBe(1);
  });

  test('규칙도 캐시되어 다시 요청하지 않는다', async () => {
    respond = () => Response.json({ domain: 'daum.net', rule: daumRule });
    await lookupRule('daum.net');
    expect((await lookupRule('daum.net')).ok).toBe(true);
    expect(calls.length).toBe(1);
  });

  test('localhost 처럼 조회할 수 없는 호스트는 요청 없이 not_found', async () => {
    respond = () => Response.json({});
    expect(await lookupRule('localhost')).toEqual({ ok: false, error: 'not_found' });
    expect(calls.length).toBe(0);
  });

  test('IP 주소도 요청 없이 not_found', async () => {
    respond = () => Response.json({});
    expect(await lookupRule('192.168.0.1')).toEqual({ ok: false, error: 'not_found' });
    expect(calls.length).toBe(0);
  });

  test('네트워크 오류는 network 이고 캐시하지 않아 다음에 다시 시도한다', async () => {
    let online = false;
    respond = () => {
      if (!online) throw new TypeError('Failed to fetch');
      return Response.json({ domain: 'daum.net', rule: daumRule });
    };
    expect(await lookupRule('daum.net')).toEqual({ ok: false, error: 'network' });
    online = true;
    expect((await lookupRule('daum.net')).ok).toBe(true);
    expect(calls.length).toBe(2);
  });

  test('서버 오류(5xx)도 network', async () => {
    respond = () => new Response('oops', { status: 500 });
    expect(await lookupRule('daum.net')).toEqual({ ok: false, error: 'network' });
  });
});

describe('개발 빌드 설정', () => {
  test('캐시를 비우면 다시 요청한다', async () => {
    respond = () => Response.json({ domain: 'daum.net', rule: daumRule });
    await lookupRule('daum.net');
    await clearCache();
    await lookupRule('daum.net');
    expect(calls.length).toBe(2);
  });

  test('캐시 비우기는 규칙 캐시만 지운다', async () => {
    respond = () => Response.json({ domain: 'daum.net', rule: daumRule });
    await setApiBaseUrl('http://localhost:3000');
    await lookupRule('daum.net');
    await clearCache();
    expect(Object.keys(area.items)).toEqual(['devApiBaseUrl']);
  });

  test('API 주소를 바꾸면 새 주소로 요청하고 캐시도 비운다', async () => {
    respond = () => Response.json({ domain: 'daum.net', rule: daumRule });
    await lookupRule('daum.net');
    await setApiBaseUrl('http://localhost:3000/');
    await lookupRule('daum.net');
    expect(calls).toEqual(['https://0password.startergate.dev/api/daum.net', 'http://localhost:3000/api/daum.net']);
  });

  test('주소를 바꾸기 전에 시작한 조회는 끝나도 캐시에 남지 않는다', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    respond = async (url) => {
      if (url.startsWith('https://0password.startergate.dev')) await gate;
      return Response.json({ domain: 'daum.net', rule: daumRule });
    };
    const stale = lookupRule('daum.net');
    while (calls.length === 0) await Promise.resolve();
    await setApiBaseUrl('http://localhost:3000');
    release();
    expect((await stale).ok).toBe(true);
    expect(area.items['ruleCache:daum.net']).toBeUndefined();
    await lookupRule('daum.net');
    expect(calls).toEqual(['https://0password.startergate.dev/api/daum.net', 'http://localhost:3000/api/daum.net']);
  });

  test('캐시를 비우기 전에 이미 시작한 저장도 지운다', async () => {
    respond = () => Response.json({ domain: 'daum.net', rule: daumRule });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const realSet = area.set;
    let writing = false;
    area.set = async (values) => {
      writing = true;
      await gate;
      await realSet(values);
    };
    const pending = lookupRule('daum.net');
    while (!writing) await new Promise((resolve) => setTimeout(resolve, 0));
    const cleared = clearCache();
    release();
    await Promise.all([pending, cleared]);
    expect(area.items['ruleCache:daum.net']).toBeUndefined();
  });

  test('빈 주소는 기본 주소로 되돌린다', async () => {
    respond = () => new Response('not found', { status: 404 });
    await setApiBaseUrl('http://localhost:3000');
    await setApiBaseUrl('  ');
    await lookupRule('daum.net');
    expect(calls).toEqual(['https://0password.startergate.dev/api/daum.net']);
    expect(area.items).toEqual({ 'ruleCache:daum.net': expect.anything() });
  });
});
