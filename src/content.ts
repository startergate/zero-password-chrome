import { describeRule } from 'zero-password/lite';
import { classifyPasswordField, FormKind, PasswordFieldContext, shouldShowRule } from './detection';
import { showDetectionBadge } from './devBadge';
import { attachFieldUi } from './fieldUi';
import { GetRuleRequest, GetRuleResponse } from './messages';
import { displayLines } from './panelLayout';

const MAX_TEXT_LENGTH = 2000;

// 이미 판별한 입력란. 같은 입력란을 다시 처리하지 않는다.
const processed = new WeakSet<HTMLInputElement>();

// 한 페이지에서는 같은 호스트의 규칙을 한 번만 요청한다.
let rulePromise: Promise<GetRuleResponse> | null = null;

function isVisible(input: HTMLInputElement): boolean {
  return input.getClientRects().length > 0 && getComputedStyle(input).visibility !== 'hidden';
}

// form 태그가 없는 SPA 화면도 있어서, 비밀번호 칸을 감싸는 가까운 묶음을 폼으로 본다
function findContainer(input: HTMLInputElement): ParentNode {
  return input.form ?? input.closest('form, [role="form"], dialog, [role="dialog"], main') ?? document.body;
}

function readText(container: ParentNode): string {
  const parts: string[] = [];
  container.querySelectorAll('h1, h2, h3, legend, button, input[type="submit"], [role="button"]').forEach((el) => {
    parts.push(el instanceof HTMLInputElement ? el.value : el.textContent ?? '');
  });
  if (container instanceof HTMLFormElement) parts.push(container.getAttribute('action') ?? '');
  parts.push(location.pathname, document.title);
  return parts.join(' ').replace(/\s+/g, ' ').slice(0, MAX_TEXT_LENGTH);
}

function readSubmitText(input: HTMLInputElement, container: ParentNode): string {
  const submit =
    input.form?.querySelector<HTMLElement>('button[type="submit"], input[type="submit"], button:not([type])') ??
    container.querySelector<HTMLElement>('button[type="submit"], input[type="submit"]');
  if (!submit) return '';
  return submit instanceof HTMLInputElement ? submit.value : submit.textContent ?? '';
}

function buildContext(input: HTMLInputElement): PasswordFieldContext {
  const container = findContainer(input);
  const passwordFields = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="password"]')).filter(
    isVisible,
  );
  return {
    autocomplete: input.autocomplete.toLowerCase(),
    siblingAutocompletes: passwordFields.filter((field) => field !== input).map((field) => field.autocomplete.toLowerCase()),
    passwordFieldCount: Math.max(passwordFields.length, 1),
    fieldText: [input.name, input.id, input.placeholder, input.getAttribute('aria-label') ?? ''].join(' '),
    submitText: readSubmitText(input, container).trim(),
    formText: readText(container),
  };
}

// 개발 빌드에서는 테스트 페이지가 <meta name="0password-test-domain"> 로 조회할 도메인을 바꿀 수 있다.
// localhost 는 규칙을 조회할 수 없는 호스트라서, 실제 규칙이 붙는 화면을 확인할 때 쓴다.
function ruleHostname(): string {
  if (__DEV__) {
    const testDomain = document.querySelector<HTMLMetaElement>('meta[name="0password-test-domain"]')?.content.trim();
    if (testDomain) return testDomain;
  }
  return location.hostname;
}

function requestRule(): Promise<GetRuleResponse> {
  if (!rulePromise) {
    const request: GetRuleRequest = { type: 'getRule', hostname: ruleHostname() };
    rulePromise = chrome.runtime
      .sendMessage<GetRuleRequest, GetRuleResponse>(request)
      .catch((): GetRuleResponse => ({ ok: false, error: 'network' }));
  }
  return rulePromise;
}

function handlePasswordField(input: HTMLInputElement, kind: FormKind): void {
  // 개발 빌드에서는 로그인/알 수 없음까지 판별 결과를 입력란 옆에 보여준다
  const updateBadge = __DEV__ ? showDetectionBadge(input, kind) : null;
  if (!shouldShowRule(kind)) return;
  requestRule().then((response) => {
    if (__DEV__) updateBadge?.(response);
    // 규칙이 없거나(not_found) 조회에 실패하면(network) 페이지에는 아무것도 띄우지 않는다 (spec §4.1)
    if (!response.ok) return;
    // 응답을 기다리는 사이 입력란이 사라졌으면(SPA 화면 전환 등) 붙이지 않는다
    if (!input.isConnected) return;
    // 문구는 db 가 브라우저 UI 언어로 만든다. 영어·한국어가 아니면 영어 (spec §4.3)
    const lines = describeRule(response.rule, { locale: chrome.i18n.getUILanguage() });
    attachFieldUi(input, displayLines(lines));
  });
}

function scan(): void {
  document.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => {
    if (processed.has(input) || !isVisible(input)) return;
    processed.add(input);
    handlePasswordField(input, classifyPasswordField(buildContext(input)));
  });
}

// DOM 변경이 몰릴 때 한 번만 다시 훑는다
let scanScheduled = false;
function scheduleScan(): void {
  if (scanScheduled) return;
  scanScheduled = true;
  setTimeout(() => {
    scanScheduled = false;
    scan();
  }, 200);
}

scan();
new MutationObserver(scheduleScan).observe(document.documentElement, {
  childList: true,
  subtree: true,
  attributes: true,
  // "비밀번호 보기" 토글이나 숨겨진 단계가 나타나는 경우
  attributeFilter: ['type', 'style', 'class', 'hidden'],
});
