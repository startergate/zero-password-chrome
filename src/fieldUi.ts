// 로그인 비밀번호 입력란에 붙는 로고 버튼과 규칙 패널 (spec §4.1~4.5).
// 페이지 스타일과 섞이지 않도록 shadow root 안에 그리고, 위치는 뷰포트 기준(position: fixed)으로 잡는다.
// 입력하는 동안 줄마다 충족 여부를 표시한다 (§4.4). 비밀번호·아이디 값은 이 파일의 지역 변수로만 쓰고
// 로그·메시지·storage 어디에도 넣지 않는다.

import { checkPassword, type Rule, type RuleLine } from 'zero-password/lite';
import { findIdField } from './idField';
import { LineState, lineStatuses, UncheckedReason } from './lineStatus';
import { Box, panelWidth, placeLogo, placePanel, spacedCharacters } from './panelLayout';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** 입력란 오른쪽에 페이지가 둔 아이콘으로 볼 최대 크기 */
const MAX_ICON_SIZE = 48;

const STYLE = `
  :host { all: initial; }
  .zp-logo, .zp-panel {
    --panel-bg: #ffffff;
    --panel-fg: #1c211f;
    --panel-line: #e3e6e4;
    --muted: #5d6662;
    --pending: #9aa39f;
    --ok: #1f8a4c;
    --bad: #c2362b;
    --shadow: 0 8px 24px rgba(20, 30, 26, .14), 0 1px 3px rgba(20, 30, 26, .12);
  }
  @media (prefers-color-scheme: dark) {
    .zp-logo, .zp-panel {
      --panel-bg: #222826;
      --panel-fg: #e6ebe8;
      --panel-line: #343c39;
      --muted: #9aa5a0;
      --pending: #6c7672;
      --ok: #4cc27f;
      --bad: #f0786d;
      --shadow: 0 8px 24px rgba(0, 0, 0, .5), 0 1px 3px rgba(0, 0, 0, .4);
    }
  }
  .zp-logo {
    position: fixed;
    box-sizing: border-box;
    width: 24px;
    height: 24px;
    margin: 0;
    padding: 2px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    cursor: pointer;
    display: grid;
    place-items: center;
    pointer-events: auto;
  }
  .zp-logo:hover { background: rgba(127, 127, 127, .15); }
  /* 입력값이 있으면 모두 충족은 초록, 미충족이 있으면 빨강. default 는 place() 가 넣는 입력란 글자색 (spec §4.5) */
  .zp-logo[data-state="met"] { color: var(--ok) !important; }
  .zp-logo[data-state="unmet"] { color: var(--bad) !important; }
  .zp-logo svg { width: 20px; height: 20px; display: block; }
  .zp-panel {
    position: fixed;
    box-sizing: border-box;
    margin: 0;
    padding: 10px 12px;
    background: var(--panel-bg);
    color: var(--panel-fg);
    border: 1px solid var(--panel-line);
    border-radius: 10px;
    box-shadow: var(--shadow);
    font: 13px/1.45 system-ui, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
    text-align: left;
    pointer-events: auto;
  }
  .zp-panel[hidden], .zp-logo[hidden], li[hidden] { display: none; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; align-items: start; }
  li.has-chars .zp-txt { cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
  .zp-ic { width: 16px; height: 16px; margin-top: 1px; }
  li[data-state="met"] .zp-txt { color: var(--muted); }
  li[data-state="unmet"] .zp-txt { color: var(--bad); font-weight: 500; }
  .zp-note { grid-column: 2; display: block; font-size: 11px; color: var(--muted); }
  .zp-note[hidden] { display: none; }
  .zp-chars {
    grid-column: 2;
    display: block;
    margin-top: 2px;
    padding: 4px 8px;
    border-radius: 6px;
    background: var(--panel-line);
    color: var(--panel-fg);
    font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
    word-break: break-all;
  }
  .zp-chars[hidden] { display: none; }
`;

function svg(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
}

// ∅ 로고 (docs/design/logo.svg). 색은 버튼의 color(currentColor)를 따른다.
function logoIcon(): SVGElement {
  const icon = svg('svg', { viewBox: '0 0 128 128', 'aria-hidden': 'true' });
  icon.append(
    svg('circle', { cx: '64', cy: '64', r: '32', fill: 'none', stroke: 'currentColor', 'stroke-width': '14' }),
    svg('line', { x1: '30', y1: '98', x2: '98', y2: '30', stroke: 'currentColor', 'stroke-width': '14', 'stroke-linecap': 'round' }),
  );
  return icon;
}

// 줄 상태 아이콘 (docs/design/screens.html 1번). 판정 전(빈칸·unchecked)은 회색 빈 원, 충족은 초록 체크, 미충족은 빨간 X
function stateIcon(state: LineState): SVGElement {
  const icon = svg('svg', { class: 'zp-ic', viewBox: '0 0 16 16', 'aria-hidden': 'true' });
  if (state === 'met') {
    icon.append(
      svg('circle', { cx: '8', cy: '8', r: '7', fill: 'var(--ok)' }),
      svg('path', {
        d: 'M4.8 8.2l2.1 2.1 4.3-4.6',
        fill: 'none',
        stroke: 'var(--panel-bg)',
        'stroke-width': '1.8',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
  } else if (state === 'unmet') {
    icon.append(
      svg('circle', { cx: '8', cy: '8', r: '7', fill: 'var(--bad)' }),
      svg('path', { d: 'M5.5 5.5l5 5M10.5 5.5l-5 5', stroke: 'var(--panel-bg)', 'stroke-width': '1.8', 'stroke-linecap': 'round' }),
    );
  } else {
    icon.append(svg('circle', { cx: '8', cy: '8', r: '6', fill: 'none', stroke: 'var(--pending)', 'stroke-width': '1.6' }));
  }
  return icon;
}

const REASON_MESSAGES: Record<UncheckedReason, string> = { idMissing: 'fieldIdMissing', idEmpty: 'fieldIdEmpty' };

function toBox(rect: DOMRect): Box {
  return { top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
}

function isShown(input: HTMLInputElement): boolean {
  return input.isConnected && input.getClientRects().length > 0 && getComputedStyle(input).visibility !== 'hidden';
}

interface FieldUi {
  input: HTMLInputElement;
  host: HTMLElement;
  logo: HTMLButtonElement;
  panel: HTMLElement | null;
  /** 패널을 띄우고 있는지. 포커스하면 열리고, 로고·Esc 로 닫거나 포커스가 빠지면 닫힌다 */
  open: boolean;
  destroy(): void;
}

const fields = new Set<FieldUi>();

// 입력란 오른쪽 안쪽에 페이지가 이미 둔 아이콘(비밀번호 보기 등)이 있으면 그 왼쪽 끝을 돌려준다
function findOccupiedLeft(field: FieldUi, rect: DOMRect): number | null {
  const x = rect.right - 12;
  const y = rect.top + rect.height / 2;
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return null;
  for (const el of document.elementsFromPoint(x, y)) {
    if (el === field.input || el === field.host || el.contains(field.input)) break;
    const r = el.getBoundingClientRect();
    // 입력란 안 오른쪽 절반에 들어 있는 아이콘 크기(가로세로 48px 이하) 요소만 기존 아이콘으로 본다.
    // 입력란을 덮는 오버레이처럼 큰 요소는 무시한다
    const insideInput =
      r.top >= rect.top - 1 && r.bottom <= rect.bottom + 1 && r.right <= rect.right + 1 && r.left > rect.left + rect.width / 2;
    if (insideInput && r.width > 0 && r.width <= MAX_ICON_SIZE && r.height <= MAX_ICON_SIZE) return r.left;
  }
  return null;
}

// 값이 같을 때 다시 쓰면 MutationObserver 가 또 불려서 끝없이 돈다
function setStyle(el: HTMLElement, name: 'top' | 'left' | 'width', value: string): void {
  if (el.style[name] !== value) el.style[name] = value;
}

function setHidden(el: HTMLElement, hidden: boolean): void {
  if (el.hidden !== hidden) el.hidden = hidden;
}

function place(field: FieldUi): void {
  if (!field.input.isConnected) {
    field.destroy();
    return;
  }
  const shown = isShown(field.input);
  setHidden(field.logo, !shown);
  // 보이는 줄이 하나도 없으면(onlyWhenUnmet 줄뿐) 패널을 띄우지 않는다 (spec §4.3)
  if (field.panel) setHidden(field.panel, !shown || !field.open || !field.panel.querySelector('li:not([hidden])'));
  if (!shown) return;

  const rect = field.input.getBoundingClientRect();
  const box = toBox(rect);
  // 로고 색은 그 입력란의 글자색을 따른다 (spec §4.2)
  const color = getComputedStyle(field.input).color;
  if (field.logo.style.color !== color) field.logo.style.color = color;
  const logo = placeLogo(box, findOccupiedLeft(field, rect));
  setStyle(field.logo, 'top', `${logo.top}px`);
  setStyle(field.logo, 'left', `${logo.left}px`);

  if (field.panel && !field.panel.hidden) {
    const viewport = { width: document.documentElement.clientWidth, height: window.innerHeight };
    // 폭에 따라 줄이 접혀 높이가 바뀌므로 폭을 먼저 정한 뒤 높이를 재서 위아래를 고른다
    setStyle(field.panel, 'width', `${panelWidth(box, viewport)}px`);
    const panel = placePanel(box, field.panel.offsetHeight, viewport);
    setStyle(field.panel, 'top', `${panel.top}px`);
    setStyle(field.panel, 'left', `${panel.left}px`);
  }
}

let placeScheduled = false;
function placeAll(): void {
  if (placeScheduled) return;
  placeScheduled = true;
  requestAnimationFrame(() => {
    placeScheduled = false;
    fields.forEach(place);
  });
}

let listening = false;
const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(placeAll) : null;
function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('resize', placeAll);
  window.addEventListener('scroll', placeAll, true);
  // 동적 폼 삽입·입력란 숨김처럼 레이아웃이 바뀌는 경우에도 위치를 다시 잡는다
  new MutationObserver(placeAll).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'class', 'hidden'],
  });
}

interface PanelRow {
  item: HTMLLIElement;
  icon: SVGElement;
  note: HTMLElement;
  state: LineState | null;
}

function buildPanel(lines: RuleLine[]): { panel: HTMLElement; rows: PanelRow[] } {
  const panel = document.createElement('div');
  panel.className = 'zp-panel';
  panel.hidden = true;
  const list = document.createElement('ul');
  const rows: PanelRow[] = [];
  for (const line of lines) {
    const item = document.createElement('li');
    const text = document.createElement('span');
    text.className = 'zp-txt';
    text.textContent = line.text;
    const icon = stateIcon('empty');
    // unchecked 줄의 이유 (spec §4.4)
    const note = document.createElement('span');
    note.className = 'zp-note';
    note.hidden = true;
    item.append(icon, text);
    // 목록이 길어 줄에 다 적지 못한 문자는 줄을 누르면 말풍선으로 보여준다 (db spec §4)
    if (line.characters) {
      item.classList.add('has-chars');
      const chars = document.createElement('span');
      chars.className = 'zp-chars';
      chars.hidden = true;
      chars.textContent = spacedCharacters(line.characters);
      item.append(chars);
      text.addEventListener('click', () => {
        chars.hidden = !chars.hidden;
        placeAll();
      });
    }
    item.append(note);
    list.append(item);
    rows.push({ item, icon, note, state: null });
  }
  panel.append(list);
  // 패널을 눌러도 입력란 포커스를 빼앗지 않는다
  panel.addEventListener('mousedown', (event) => event.preventDefault());
  return { panel, rows };
}

// 줄 상태를 그린다. 상태가 그대로면 DOM 을 건드리지 않는다 (MutationObserver 가 다시 불리지 않게)
function renderRow(row: PanelRow, state: LineState, reason: UncheckedReason | undefined, shown: boolean): void {
  setHidden(row.item, !shown);
  // 이유는 상태가 같은 unchecked 여도 바뀔 수 있다 (아이디 칸 못 찾음 ↔ 비어 있음)
  setHidden(row.note, !reason);
  const note = reason ? chrome.i18n.getMessage(REASON_MESSAGES[reason]) : '';
  if (row.note.textContent !== note) row.note.textContent = note;
  if (row.state === state) return;
  row.state = state;
  row.item.dataset.state = state;
  const icon = stateIcon(state);
  row.icon.replaceWith(icon);
  row.icon = icon;
}

/**
 * 입력란에 로고 버튼과 규칙 패널을 붙이고, 입력하는 동안 `rule` 로 줄마다 충족 여부를 표시한다 (spec §4.4).
 * `lines` 는 `describeRule(rule)` 결과 그대로다. 보이는 줄이 없으면 로고만 보인다 (spec §4.3).
 * 같은 입력란에 두 번 붙이지 않는 것은 부르는 쪽(content.ts)이 맡는다.
 */
export function attachFieldUi(input: HTMLInputElement, rule: Rule, lines: RuleLine[]): void {
  listen();

  const host = document.createElement('div');
  host.setAttribute('data-0password-field', '');
  host.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647;';
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLE;

  const logo = document.createElement('button');
  logo.type = 'button';
  logo.className = 'zp-logo';
  logo.setAttribute('aria-label', '0Password');
  // 페이지의 Tab 순서(비밀번호 → 로그인 버튼)를 바꾸지 않도록 Tab 으로는 가지 않게 한다
  logo.tabIndex = -1;
  logo.append(logoIcon());

  const built = lines.length > 0 ? buildPanel(lines) : null;
  const panel = built?.panel ?? null;
  shadow.append(style, logo, ...(panel ? [panel] : []));
  document.documentElement.append(host);

  const setOpen = (open: boolean) => {
    field.open = open;
    if (panel) logo.setAttribute('aria-expanded', String(open));
    place(field);
  };
  // 비밀번호·아이디 값을 읽어 줄 상태와 로고 색을 다시 정한다. 값은 이 함수 안에서만 쓴다
  const update = () => {
    const password = input.value;
    const idField = findIdField(input);
    const violations = password ? checkPassword(rule, password, { id: idField.value || undefined }) : [];
    const result = lineStatuses(lines, violations, { passwordEmpty: password === '', id: idField.state });
    built?.rows.forEach((row, index) => {
      const status = result.lines[index];
      renderRow(row, status.state, status.reason, status.shown);
    });
    if (logo.dataset.state !== result.logo) logo.dataset.state = result.logo;
    place(field);
  };
  // 비밀번호 칸과 아이디 칸 어느 쪽이 바뀌어도 다시 정한다. 아이디 칸은 바뀔 수 있어 문서에서 받는다
  const onInput = (event: Event) => {
    if (event.target instanceof HTMLInputElement) update();
  };
  const onFocus = () => {
    // 비밀번호 관리자가 이벤트 없이 값을 채웠을 수 있다
    update();
    setOpen(true);
  };
  const onBlur = () => setOpen(false);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && field.open) setOpen(false);
  };

  const field: FieldUi = {
    input,
    host,
    logo,
    panel,
    open: false,
    destroy() {
      fields.delete(field);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('change', onInput, true);
      resizeObserver?.unobserve(input);
      input.removeEventListener('focus', onFocus);
      input.removeEventListener('blur', onBlur);
      input.removeEventListener('keydown', onKeyDown);
      host.remove();
    },
  };

  // 버튼을 눌러도 입력란 포커스는 유지한다. 누를 때마다 패널을 닫고 연다 (spec §4.5)
  logo.addEventListener('mousedown', (event) => event.preventDefault());
  logo.addEventListener('click', () => {
    if (document.activeElement !== input) {
      // 포커스가 없으면 입력란에 포커스를 주고, 그러면 패널이 열린다
      input.focus();
      return;
    }
    if (panel) setOpen(!field.open);
  });

  input.addEventListener('focus', onFocus);
  input.addEventListener('blur', onBlur);
  input.addEventListener('keydown', onKeyDown);
  document.addEventListener('input', onInput, true);
  document.addEventListener('change', onInput, true);
  resizeObserver?.observe(input);
  fields.add(field);
  update();
  setOpen(document.activeElement === input);
}
