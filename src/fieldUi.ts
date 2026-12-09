// 로그인 비밀번호 입력란에 붙는 로고 버튼과 규칙 패널 (spec §4.1~4.3, §4.5).
// 페이지 스타일과 섞이지 않도록 shadow root 안에 그리고, 위치는 뷰포트 기준(position: fixed)으로 잡는다.
// 입력값은 읽지 않는다. 충족 여부 표시(#4)는 이 위에 붙인다.

import type { RuleLine } from 'zero-password/lite';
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
    --shadow: 0 8px 24px rgba(20, 30, 26, .14), 0 1px 3px rgba(20, 30, 26, .12);
  }
  @media (prefers-color-scheme: dark) {
    .zp-logo, .zp-panel {
      --panel-bg: #222826;
      --panel-fg: #e6ebe8;
      --panel-line: #343c39;
      --muted: #9aa5a0;
      --pending: #6c7672;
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
  .zp-panel[hidden], .zp-logo[hidden] { display: none; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 6px; align-items: start; }
  li.has-chars .zp-txt { cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
  .zp-ic { width: 16px; height: 16px; margin-top: 1px; }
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

// 입력 전 상태 아이콘(회색 빈 원). 충족·미충족 아이콘은 #4 에서 붙인다.
function pendingIcon(): SVGElement {
  const icon = svg('svg', { class: 'zp-ic', viewBox: '0 0 16 16', 'aria-hidden': 'true' });
  icon.append(svg('circle', { cx: '8', cy: '8', r: '6', fill: 'none', stroke: 'var(--pending)', 'stroke-width': '1.6' }));
  return icon;
}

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
  if (field.panel) setHidden(field.panel, !shown || !field.open);
  if (!shown) return;

  const rect = field.input.getBoundingClientRect();
  const box = toBox(rect);
  // 로고 색은 그 입력란의 글자색을 따른다 (spec §4.2)
  const color = getComputedStyle(field.input).color;
  if (field.logo.style.color !== color) field.logo.style.color = color;
  const logo = placeLogo(box, findOccupiedLeft(field, rect));
  setStyle(field.logo, 'top', `${logo.top}px`);
  setStyle(field.logo, 'left', `${logo.left}px`);

  if (field.panel && field.open) {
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

function buildPanel(lines: RuleLine[]): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'zp-panel';
  panel.hidden = true;
  const list = document.createElement('ul');
  for (const line of lines) {
    const item = document.createElement('li');
    const text = document.createElement('span');
    text.className = 'zp-txt';
    text.textContent = line.text;
    item.append(pendingIcon(), text);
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
    list.append(item);
  }
  panel.append(list);
  // 패널을 눌러도 입력란 포커스를 빼앗지 않는다
  panel.addEventListener('mousedown', (event) => event.preventDefault());
  return panel;
}

/**
 * 입력란에 로고 버튼과 규칙 패널을 붙인다. `lines` 가 비어 있으면 로고만 붙인다 (spec §4.3).
 * 같은 입력란에 두 번 붙이지 않는 것은 부르는 쪽(content.ts)이 맡는다.
 */
export function attachFieldUi(input: HTMLInputElement, lines: RuleLine[]): void {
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

  const panel = lines.length > 0 ? buildPanel(lines) : null;
  shadow.append(style, logo, ...(panel ? [panel] : []));
  document.documentElement.append(host);

  const setOpen = (open: boolean) => {
    field.open = open;
    if (panel) logo.setAttribute('aria-expanded', String(open));
    place(field);
  };
  const onFocus = () => setOpen(true);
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
  resizeObserver?.observe(input);
  fields.add(field);
  setOpen(document.activeElement === input);
}
