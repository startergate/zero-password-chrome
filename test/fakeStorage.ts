// 테스트용 chrome.storage.local 대역. ruleStorage.ts 의 StorageArea 만큼만 흉내 낸다.

import type { StorageArea } from '../src/ruleStorage';

export interface FakeStorageArea extends StorageArea {
  items: Record<string, unknown>;
}

export function createFakeStorageArea(initial: Record<string, unknown> = {}): FakeStorageArea {
  const items: Record<string, unknown> = { ...initial };
  return {
    items,
    async get(keys) {
      if (keys === null) return { ...items };
      return keys in items ? { [keys]: items[keys] } : {};
    },
    async set(values) {
      Object.assign(items, values);
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete items[key];
    },
  };
}
