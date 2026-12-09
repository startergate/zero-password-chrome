import { DevResponse, isDevClearCacheRequest, isDevSetApiBaseUrlRequest, isGetRuleRequest } from './messages';
import { clearCache, lookupRule, setApiBaseUrl } from './rules';

chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension installed');
});

const DEV_OK: DevResponse = { ok: true };

// content script 가 보낸 메시지의 url 은 그 웹 페이지 주소라 익스텐션 주소로 시작하지 않는다
function isExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && (sender.url ?? '').startsWith(chrome.runtime.getURL(''));
}

chrome.runtime.onMessage.addListener(
  (message: unknown, sender: chrome.runtime.MessageSender, sendResponse: (response?: unknown) => void) => {
    if (isGetRuleRequest(message)) {
      lookupRule(message.hostname).then(sendResponse);
      // 비동기로 응답하므로 채널을 열어 둔다
      return true;
    }
    // 개발 빌드 전용 메시지. 프로덕션 빌드에서는 통째로 빠진다 (spec §2.2).
    // 페이지에서 도는 content script 가 아니라 익스텐션 페이지(팝업)에서 온 것만 받는다.
    if (__DEV__ && isExtensionPage(sender)) {
      if (isDevSetApiBaseUrlRequest(message)) {
        setApiBaseUrl(message.url).then(() => sendResponse(DEV_OK));
        return true;
      }
      if (isDevClearCacheRequest(message)) {
        clearCache().then(() => sendResponse(DEV_OK));
        return true;
      }
    }
    return false;
  }
);
