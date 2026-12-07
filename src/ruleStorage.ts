// lite 클라이언트가 규칙 캐시를 두는 저장소. chrome 이 직접 정한 키 접두사를 써서
// 캐시 비우기(개발 빌드)를 lite 내부 키에 기대지 않고 이 저장소 안에서 끝낸다 (spec §5.1).

import type { CachedRule, RuleStorage } from 'zero-password/lite';

/** 규칙 캐시 키 접두사. 뒤에 조회한 호스트 이름이 붙는다 */
export const RULE_CACHE_PREFIX = 'ruleCache:';

/** chrome.storage.local 중 여기서 쓰는 부분 */
export interface StorageArea {
  get(keys: string | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

export function createRuleStorage(area: StorageArea): RuleStorage {
  return {
    get: async (domain) => (await area.get(RULE_CACHE_PREFIX + domain))[RULE_CACHE_PREFIX + domain] as CachedRule | undefined,
    set: (domain, value) => area.set({ [RULE_CACHE_PREFIX + domain]: value }),
  };
}

/** 규칙 캐시만 지운다. 다른 설정(개발용 API 주소 등)은 남긴다 */
export async function clearRuleCache(area: StorageArea): Promise<void> {
  const keys = Object.keys(await area.get(null)).filter((key) => key.startsWith(RULE_CACHE_PREFIX));
  if (keys.length > 0) await area.remove(keys);
}
