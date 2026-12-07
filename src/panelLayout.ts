// 규칙 패널과 입력란 로고의 위치·표시 줄을 정하는 순수 함수. DOM 에 의존하지 않는다 (spec §4.2, §4.3).

import type { RuleLine } from 'zero-password/lite';

export interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

/** 입력란과 패널 사이 간격 */
export const PANEL_GAP = 6;
/** 패널 최소 폭. 입력란이 이보다 좁으면 이 폭으로 그린다 */
export const PANEL_MIN_WIDTH = 240;
/** 입력란 오른쪽 로고 버튼 크기 */
export const LOGO_SIZE = 24;
/** 입력란 오른쪽 끝(또는 기존 아이콘)과 로고 사이 간격 */
export const LOGO_INSET = 6;

export interface PanelPlacement {
  top: number;
  left: number;
  width: number;
  /** 아래 공간이 모자라 입력란 위에 띄웠는지 */
  above: boolean;
}

/** 패널 폭: 입력란 폭, 단 최소 폭 이상. 화면이 그보다 좁으면 화면 폭 */
export function panelWidth(input: Box, viewport: Viewport): number {
  return Math.min(Math.max(input.width, PANEL_MIN_WIDTH), viewport.width);
}

/**
 * 패널 위치(뷰포트 좌표). 입력란 바로 아래에 붙이고 폭은 입력란에 맞춘다.
 * 아래에 다 들어가지 않으면 위에 띄우고, 위에도 다 안 들어가면 공간이 더 넓은 쪽에 둔다.
 */
export function placePanel(input: Box, panelHeight: number, viewport: Viewport): PanelPlacement {
  const width = panelWidth(input, viewport);
  const spaceBelow = viewport.height - input.bottom - PANEL_GAP;
  const spaceAbove = input.top - PANEL_GAP;
  const above = panelHeight > spaceBelow && (panelHeight <= spaceAbove || spaceAbove > spaceBelow);
  const top = above ? input.top - PANEL_GAP - panelHeight : input.bottom + PANEL_GAP;
  // 최소 폭 때문에 넓어진 패널이 화면 오른쪽 밖으로 나가지 않게 한다
  const left = Math.max(0, Math.min(input.left, viewport.width - width));
  return { top, left, width, above };
}

/**
 * 로고 버튼 위치(뷰포트 좌표). 입력란 안쪽 오른쪽, 세로 가운데에 둔다.
 * `occupiedLeft` 는 입력란 오른쪽에 이미 있는 아이콘(비밀번호 보기 등)의 왼쪽 끝이다. 있으면 그 왼쪽에 둔다.
 */
export function placeLogo(input: Box, occupiedLeft: number | null): { top: number; left: number } {
  const rightEdge = occupiedLeft ?? input.right;
  return {
    top: input.top + (input.height - LOGO_SIZE) / 2,
    left: rightEdge - LOGO_INSET - LOGO_SIZE,
  };
}

/**
 * 패널에 그릴 줄. `onlyWhenUnmet` 줄(공백·한글 등 사용 불가)은 입력값이 그 조건을 어길 때만 보이는데,
 * 충족 여부 표시(#4) 전에는 판정하지 않으므로 늘 뺀다.
 */
export function displayLines(lines: RuleLine[]): RuleLine[] {
  return lines.filter((line) => !line.onlyWhenUnmet);
}

/** `characters` 목록을 말풍선에 보여줄 문자열로 바꾼다 (문자 사이에 공백) */
export function spacedCharacters(characters: string): string {
  return Array.from(characters).join(' ');
}
