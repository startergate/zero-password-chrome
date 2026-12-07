import { describe, expect, test } from 'bun:test';
import { describeRule } from 'zero-password/lite';
import {
  Box,
  displayLines,
  LOGO_INSET,
  LOGO_SIZE,
  PANEL_GAP,
  PANEL_MIN_WIDTH,
  placeLogo,
  placePanel,
  spacedCharacters,
} from '../src/panelLayout';

function box(left: number, top: number, width: number, height: number): Box {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

const viewport = { width: 1000, height: 800 };

describe('placePanel', () => {
  test('입력란 바로 아래에 붙고 폭은 입력란에 맞춘다', () => {
    expect(placePanel(box(100, 200, 300, 40), 120, viewport)).toEqual({
      top: 240 + PANEL_GAP,
      left: 100,
      width: 300,
      above: false,
    });
  });

  test('입력란이 좁으면 최소 폭으로 그린다', () => {
    expect(placePanel(box(100, 200, 160, 40), 120, viewport).width).toBe(PANEL_MIN_WIDTH);
  });

  test('아래 공간이 없으면 위로 띄운다', () => {
    expect(placePanel(box(100, 700, 300, 40), 120, viewport)).toEqual({
      top: 700 - PANEL_GAP - 120,
      left: 100,
      width: 300,
      above: true,
    });
  });

  test('위아래 모두 모자라면 더 넓은 쪽에 둔다', () => {
    const small = { width: 1000, height: 200 };
    expect(placePanel(box(0, 60, 300, 40), 150, small).above).toBe(false);
    expect(placePanel(box(0, 120, 300, 40), 150, small).above).toBe(true);
  });

  test('화면이 최소 폭보다 좁으면 화면 폭에 맞춘다', () => {
    expect(placePanel(box(10, 200, 100, 40), 120, { width: 200, height: 800 })).toMatchObject({ left: 0, width: 200 });
  });

  test('화면 오른쪽 밖으로 나가지 않는다', () => {
    expect(placePanel(box(900, 200, 100, 40), 120, viewport).left).toBe(1000 - PANEL_MIN_WIDTH);
  });
});

describe('placeLogo', () => {
  test('입력란 안쪽 오른쪽, 세로 가운데에 둔다', () => {
    expect(placeLogo(box(100, 200, 300, 40), null)).toEqual({
      top: 200 + (40 - LOGO_SIZE) / 2,
      left: 400 - LOGO_INSET - LOGO_SIZE,
    });
  });

  test('기존 오른쪽 아이콘이 있으면 그 왼쪽에 둔다', () => {
    expect(placeLogo(box(100, 200, 300, 40), 370).left).toBe(370 - LOGO_INSET - LOGO_SIZE);
  });
});

describe('displayLines', () => {
  test('onlyWhenUnmet 줄은 뺀다', () => {
    const lines = displayLines(describeRule({ length: { min: 8, max: 16 } }, { locale: 'ko' }));
    expect(lines.map((line) => line.text)).toEqual(['8~16자']);
  });

  test('제한이 없는 규칙은 줄이 없다', () => {
    expect(displayLines(describeRule({}, { locale: 'ko' }))).toEqual([]);
  });
});

test('spacedCharacters 는 문자 사이에 공백을 넣는다', () => {
  expect(spacedCharacters('!@#')).toBe('! @ #');
});
