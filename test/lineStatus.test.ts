import { describe, expect, test } from 'bun:test';
import { checkPassword, describeRule, type Rule } from 'zero-password/lite';
import { IdFieldState, lineStatuses } from '../src/lineStatus';

const rule: Rule = {
  length: { min: 8, max: 16 },
  number: { allow: true, require: true },
  forbidden: { id: true },
};
const lines = describeRule(rule, { locale: 'ko' });

function check(password: string, id: IdFieldState = 'found', idValue = 'hoseung') {
  const violations = password ? checkPassword(rule, password, { id: id === 'found' ? idValue : undefined }) : [];
  return lineStatuses(lines, violations, { passwordEmpty: password === '', id });
}

function byText(result: ReturnType<typeof check>, text: string) {
  const index = lines.findIndex((line) => line.text === text);
  expect(index).toBeGreaterThanOrEqual(0);
  return result.lines[index];
}

describe('lineStatuses', () => {
  test('줄 순서와 개수를 그대로 둔다', () => {
    expect(check('abc').lines).toHaveLength(lines.length);
  });

  test('비밀번호가 비면 모든 줄이 empty, 로고는 default', () => {
    const result = check('', 'missing');
    expect(result.lines.every((status) => status.state === 'empty')).toBe(true);
    expect(result.logo).toBe('default');
  });

  test('비밀번호가 비면 onlyWhenUnmet 줄은 보이지 않는다', () => {
    const result = check('');
    lines.forEach((line, index) => expect(result.lines[index].shown).toBe(!line.onlyWhenUnmet));
  });

  test('채운 줄은 met, 못 채운 줄은 unmet', () => {
    const result = check('abcd');
    expect(byText(result, '8~16자').state).toBe('unmet');
    expect(byText(result, '숫자 포함').state).toBe('unmet');
    expect(byText(result, '아이디 포함 불가').state).toBe('met');
    expect(result.logo).toBe('unmet');
  });

  test('모두 채우면 로고는 met', () => {
    const result = check('abcd1234');
    expect(result.lines.filter((status) => status.shown).every((status) => status.state === 'met')).toBe(true);
    expect(result.logo).toBe('met');
  });

  test('아이디가 들어가면 아이디 줄이 unmet', () => {
    const result = check('HoSeung1234');
    expect(byText(result, '아이디 포함 불가').state).toBe('unmet');
    expect(result.logo).toBe('unmet');
  });

  test('아이디 칸을 못 찾으면 아이디 줄은 unchecked(idMissing)', () => {
    expect(byText(check('abcd1234', 'missing'), '아이디 포함 불가')).toEqual({
      state: 'unchecked',
      reason: 'idMissing',
      shown: true,
    });
  });

  test('아이디 칸이 비면 아이디 줄은 unchecked(idEmpty)', () => {
    expect(byText(check('abcd1234', 'empty'), '아이디 포함 불가')).toMatchObject({ state: 'unchecked', reason: 'idEmpty' });
  });

  test('unchecked 줄은 로고 색에 반영하지 않는다', () => {
    expect(check('abcd1234', 'missing').logo).toBe('met');
    expect(check('abcd', 'missing').logo).toBe('unmet');
  });

  test('판정한 줄이 unchecked 뿐이면 로고는 default', () => {
    const idOnly: Rule = { forbidden: { id: true } };
    const idLines = describeRule(idOnly, { locale: 'ko' });
    const result = lineStatuses(idLines, checkPassword(idOnly, 'abc'), { passwordEmpty: false, id: 'missing' });
    expect(result.logo).toBe('default');
  });

  test('onlyWhenUnmet 줄은 미충족일 때만 보인다', () => {
    const index = lines.findIndex((line) => line.onlyWhenUnmet);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(check('abcd1234').lines[index]).toEqual({ state: 'met', shown: false });
    const result = check('abcd1234가');
    expect(result.lines[index]).toEqual({ state: 'unmet', shown: true });
    expect(result.logo).toBe('unmet');
  });

  test('제한이 없는 규칙은 보이는 줄이 없으면 default, 지원하지 않는 문자를 넣으면 unmet', () => {
    const empty = describeRule({}, { locale: 'ko' });
    expect(lineStatuses(empty, [], { passwordEmpty: false, id: 'found' }).logo).toBe('default');
    expect(lineStatuses(empty, ['unsupportedCharacter'], { passwordEmpty: false, id: 'found' }).logo).toBe('unmet');
  });
});
