// content script·popup → background 메시지 형식 (spec §2.2)

import type { Rule } from 'zero-password/lite';

export interface GetRuleRequest {
  type: 'getRule';
  hostname: string;
}

export type GetRuleResponse =
  | { ok: true; domain: string; rule: Rule }
  | { ok: false; error: 'not_found' | 'network' };

/** 개발 빌드 전용: API 주소를 바꾼다. `url` 이 비어 있으면 기본 주소로 되돌린다 */
export interface DevSetApiBaseUrlRequest {
  type: 'devSetApiBaseUrl';
  url: string;
}

/** 개발 빌드 전용: lite 캐시를 지운다 */
export interface DevClearCacheRequest {
  type: 'devClearCache';
}

export type DevResponse = { ok: true };

export type Message = GetRuleRequest | DevSetApiBaseUrlRequest | DevClearCacheRequest;

function hasType(message: unknown, type: string): message is Record<string, unknown> {
  return typeof message === 'object' && message !== null && (message as { type?: unknown }).type === type;
}

export function isGetRuleRequest(message: unknown): message is GetRuleRequest {
  return hasType(message, 'getRule') && typeof message.hostname === 'string';
}

export function isDevSetApiBaseUrlRequest(message: unknown): message is DevSetApiBaseUrlRequest {
  return hasType(message, 'devSetApiBaseUrl') && typeof message.url === 'string';
}

export function isDevClearCacheRequest(message: unknown): message is DevClearCacheRequest {
  return hasType(message, 'devClearCache');
}
