// background 에서 쓰는 규칙 조회. zero-password lite 클라이언트로 API 에서 규칙을 받아온다.
// 클라이언트는 받은 결과(규칙 없음 포함)를 chrome.storage.local 에 하루 동안 캐시하고,
// 네트워크·서버 오류는 캐시하지 않아 다음 요청에서 다시 시도한다.

import { createLiteClient, type LiteClient, type RuleStorage } from 'zero-password/lite';
import { DEV_API_BASE_URL_KEY } from './devSettings';
import { GetRuleResponse } from './messages';
import { clearRuleCache, createRuleStorage } from './ruleStorage';

// 서비스 워커가 다시 뜰 때마다 새로 만든다. 개발 빌드에서는 저장해 둔 API 주소를 읽어야 해서 비동기다.
let clientPromise: Promise<LiteClient> | null = null;
// 캐시를 비울 때마다 올린다. 비우기 전에 시작한 조회가 늦게 끝나 이전 결과를 다시 써넣지 않게 한다.
let cacheGeneration = 0;
// 비우는 중에 들어온 조회는 다 비운 뒤에 시작한다 (지워지기 전의 캐시를 읽지 않게)
let clearing: Promise<void> = Promise.resolve();
// 이미 시작한 캐시 쓰기. 비우기는 이것들이 끝난 뒤에 키를 지운다
const pendingWrites = new Set<Promise<void>>();

async function createClient(): Promise<LiteClient> {
  const generation = cacheGeneration;
  const ruleStorage = createRuleStorage(chrome.storage.local);
  const storage: RuleStorage = {
    get: (key) => ruleStorage.get(key),
    set: async (key, value) => {
      if (generation !== cacheGeneration) return;
      const write = Promise.resolve(ruleStorage.set(key, value));
      pendingWrites.add(write);
      try {
        await write;
      } finally {
        pendingWrites.delete(write);
      }
    },
  };
  if (__DEV__) {
    const apiBaseUrl = (await chrome.storage.local.get(DEV_API_BASE_URL_KEY))[DEV_API_BASE_URL_KEY];
    if (typeof apiBaseUrl === 'string' && apiBaseUrl !== '') return createLiteClient({ storage, apiBaseUrl });
  }
  // 기본값: https://0password.startergate.dev, 하루 동안 유효
  return createLiteClient({ storage });
}

function getClient(): Promise<LiteClient> {
  clientPromise ??= createClient();
  return clientPromise;
}

export async function lookupRule(hostname: string): Promise<GetRuleResponse> {
  try {
    await clearing;
    const match = await (await getClient()).findRule(hostname);
    if (!match) return { ok: false, error: 'not_found' };
    return { ok: true, domain: match.domain, rule: match.rule };
  } catch (error) {
    console.warn('[0password] 규칙 조회 실패', hostname, error);
    return { ok: false, error: 'network' };
  }
}

/** 개발 빌드: lite 캐시를 비운다. 진행 중이던 조회의 결과는 캐시에 남기지 않는다 */
export async function clearCache(): Promise<void> {
  cacheGeneration += 1;
  clientPromise = null;
  const done = Promise.allSettled([...pendingWrites]).then(() => clearRuleCache(chrome.storage.local));
  clearing = done.catch(() => {});
  await done;
}

/**
 * 개발 빌드: API 주소를 바꾸고 클라이언트를 새로 만든다. 빈 값이면 기본 주소로 되돌린다.
 * 캐시 키에 주소가 들어가지 않아 이전 서버의 결과가 남으므로 캐시도 비운다 (spec §5.1).
 */
export async function setApiBaseUrl(url: string): Promise<void> {
  const value = url.trim();
  if (value === '') await chrome.storage.local.remove(DEV_API_BASE_URL_KEY);
  else await chrome.storage.local.set({ [DEV_API_BASE_URL_KEY]: value });
  await clearCache();
}
