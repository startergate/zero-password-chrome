// 익스텐션 아이콘 팝업 (spec §5). 현재 탭의 호스트로 background 에 규칙을 요청해 보여준다.
// 로그인 입력란 판별 결과와 상관없이 동작한다.

import { DEFAULT_API_BASE_URL } from 'zero-password/lite';
import { DEV_API_BASE_URL_KEY, isValidApiBaseUrl } from './devSettings';
import { DevClearCacheRequest, DevResponse, DevSetApiBaseUrlRequest, GetRuleRequest, GetRuleResponse } from './messages';
import { createLatestRequest, hostOf, isOtherDomainMatch, PopupState, stateFromResponse } from './popupState';
import { buildReportUrl } from './report';

const t = (key: string, substitutions?: string | string[]) => chrome.i18n.getMessage(key, substitutions);

const body = document.getElementById('body') as HTMLElement;
const retryButton = document.getElementById('retry') as HTMLButtonElement;
const reportButton = document.getElementById('report') as HTMLButtonElement;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function empty(title: string, detail?: string): HTMLElement {
  const box = el('div', 'p-empty');
  box.append(el('strong', undefined, title));
  if (detail) box.append(el('span', 'p-sub', detail));
  return box;
}

function ruleList(state: Extract<PopupState, { kind: 'rule' }>): HTMLElement {
  const list = el('ul', 'p-rules');
  if (state.lines.length === 0) {
    list.append(el('li', undefined, t('popupNoRequirements')));
    return list;
  }
  for (const line of state.lines) {
    const item = el('li');
    if (line.characters) {
      // 목록이 길어 줄에 다 적지 못한 문자는 줄을 누르면 펼친다 (db spec §4)
      const toggle = el('button', 'chars-toggle', line.text);
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.title = t('popupShowCharacters');
      const chars = el('span', 'chars', Array.from(line.characters).join(' '));
      chars.hidden = true;
      toggle.addEventListener('click', () => {
        chars.hidden = !chars.hidden;
        toggle.setAttribute('aria-expanded', String(!chars.hidden));
      });
      item.append(toggle, chars);
    } else {
      item.textContent = line.text;
    }
    list.append(item);
  }
  return list;
}

// 자리 표시 줄만 있는 동안 스크린 리더가 읽을 이름
function bodyLabel(label: string | null): void {
  if (label) body.setAttribute('aria-label', label);
  else body.removeAttribute('aria-label');
}

function render(state: PopupState): void {
  body.replaceChildren();
  body.setAttribute('aria-busy', String(state.kind === 'loading'));
  bodyLabel(null);
  // 버튼은 머리의 "0Password" 오른쪽에 둔다. 제보하기는 규칙 있음·없음에서만, 규칙 없음에서는 강조한다 (spec §5)
  retryButton.hidden = state.kind !== 'error';
  reportState = state.kind === 'rule' || state.kind === 'notFound' ? state : null;
  reportButton.hidden = !reportState;
  reportButton.classList.toggle('primary', state.kind === 'notFound');

  if (state.kind === 'notWeb') {
    body.append(empty(t('popupNotWebTitle')));
    return;
  }

  const host = el('div', 'p-host', state.host);
  switch (state.kind) {
    case 'loading': {
      body.append(host);
      for (const width of ['70%', '45%', '55%']) {
        const bar = el('div', 'skel');
        bar.style.width = width;
        body.append(bar);
      }
      bodyLabel(t('popupLoading'));
      break;
    }
    case 'rule': {
      const heading = el('div');
      const subtitle = isOtherDomainMatch(state) ? t('popupOtherDomainRules', state.domain) : t('popupRulesTitle');
      heading.append(host, el('div', 'p-sub', subtitle));
      body.append(heading, ruleList(state));
      break;
    }
    case 'notFound':
      body.append(host, empty(t('popupNotFoundTitle'), t('popupNotFoundBody')));
      break;
    case 'error':
      body.append(host, empty(t('popupErrorTitle'), t('popupErrorBody')));
      break;
  }
}

let currentHost: string | null = null;
let currentUrl = '';
/** 제보하기 버튼이 쓸 지금 상태 (규칙 있음·없음일 때만) */
let reportState: Extract<PopupState, { kind: 'rule' | 'notFound' }> | null = null;

// db 저장소의 규칙 요청 이슈 폼을 새 탭으로 연다 (spec §6)
function openReport(): void {
  if (!reportState) return;
  const match = reportState.kind === 'rule' ? { domain: reportState.domain, rule: reportState.rule } : null;
  chrome.tabs.create({ url: buildReportUrl({ host: reportState.host, pageUrl: currentUrl, match }) });
}
const latestLoad = createLatestRequest();

async function load(): Promise<void> {
  const isLatest = latestLoad.begin();
  if (!currentHost) {
    render({ kind: 'notWeb' });
    return;
  }
  const host = currentHost;
  render({ kind: 'loading', host });
  const request: GetRuleRequest = { type: 'getRule', hostname: host };
  const response = await chrome.runtime
    .sendMessage<GetRuleRequest, GetRuleResponse>(request)
    .catch((): GetRuleResponse => ({ ok: false, error: 'network' }));
  if (!isLatest()) return;
  render(stateFromResponse(host, response ?? { ok: false, error: 'network' }, chrome.i18n.getUILanguage()));
}

// 개발 빌드에서만: API 주소 바꾸기, 캐시 비우기 (spec §5.1). 프로덕션 빌드에서는 통째로 빠진다.
async function renderDevSettings(): Promise<void> {
  (document.getElementById('dev-badge') as HTMLElement).hidden = false;

  const section = el('section', 'p-dev');
  const label = el('label', undefined, t('devApiBaseUrl'));
  label.htmlFor = 'api';
  const input = el('input');
  input.id = 'api';
  input.type = 'url';
  input.spellcheck = false;
  const stored = (await chrome.storage.local.get(DEV_API_BASE_URL_KEY))[DEV_API_BASE_URL_KEY];
  input.value = typeof stored === 'string' && stored !== '' ? stored : DEFAULT_API_BASE_URL;
  const error = el('div', 'error', t('devInvalidUrl'));
  error.hidden = true;

  const row = el('div', 'row');
  const useDefault = el('button', 'pbtn', t('devUseDefault'));
  useDefault.type = 'button';
  const clearCache = el('button', 'pbtn', t('devClearCache'));
  clearCache.type = 'button';
  row.append(useDefault, clearCache);
  section.append(label, input, error, row);
  document.body.append(section);

  const setApiBaseUrl = async (url: string) => {
    const valid = isValidApiBaseUrl(url);
    input.setAttribute('aria-invalid', String(!valid));
    error.hidden = valid;
    if (!valid) return;
    // 기본 주소를 그대로 적으면 따로 저장하지 않는다
    const value = url.trim().replace(/\/+$/, '') === DEFAULT_API_BASE_URL ? '' : url;
    await chrome.runtime.sendMessage<DevSetApiBaseUrlRequest, DevResponse>({ type: 'devSetApiBaseUrl', url: value });
    await load();
  };

  input.addEventListener('change', () => setApiBaseUrl(input.value));
  useDefault.addEventListener('click', () => {
    input.value = DEFAULT_API_BASE_URL;
    setApiBaseUrl('');
  });
  clearCache.addEventListener('click', async () => {
    await chrome.runtime.sendMessage<DevClearCacheRequest, DevResponse>({ type: 'devClearCache' });
    await load();
  });
}

async function main(): Promise<void> {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  retryButton.textContent = t('popupRetry');
  retryButton.addEventListener('click', () => load());
  reportButton.textContent = t('popupReport');
  reportButton.addEventListener('click', openReport);
  if (__DEV__) renderDevSettings();

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentHost = hostOf(tab?.url);
  currentUrl = tab?.url ?? '';
  await load();
}

main();
