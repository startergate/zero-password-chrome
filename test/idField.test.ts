import { describe, expect, test } from 'bun:test';
import { IdFieldCandidate, idFieldState, pickIdField } from '../src/idField';

function field(overrides: Partial<IdFieldCandidate> = {}): IdFieldCandidate {
  return { autocomplete: '', type: 'text', name: '', id: '', placeholder: '', ...overrides };
}

describe('pickIdField', () => {
  test('후보가 없으면 -1', () => {
    expect(pickIdField([])).toBe(-1);
  });

  test('autocomplete username/email 이 가장 먼저', () => {
    const candidates = [field({ type: 'email' }), field({ name: 'userid' }), field({ autocomplete: 'username' }), field()];
    expect(pickIdField(candidates)).toBe(2);
    expect(pickIdField([field({ type: 'email' }), field({ autocomplete: 'section-login email' })])).toBe(1);
  });

  test('다음은 type=email', () => {
    expect(pickIdField([field({ type: 'email' }), field({ name: 'userid' }), field()])).toBe(0);
  });

  test('다음은 name·id·placeholder 의 아이디 단서', () => {
    expect(pickIdField([field({ name: 'login_name' }), field({ placeholder: '아이디' }), field({ name: 'captcha' })])).toBe(1);
    expect(pickIdField([field({ id: 'USER' }), field({ name: 'otp' })])).toBe(0);
    expect(pickIdField([field({ placeholder: '이메일 주소' }), field({ name: 'otp' })])).toBe(0);
  });

  test('단서가 없으면 비밀번호 칸 바로 앞 칸', () => {
    expect(pickIdField([field({ name: 'a' }), field({ name: 'b' })])).toBe(1);
  });

  test('같은 단계에 여럿이면 비밀번호 칸에 가까운 칸', () => {
    expect(pickIdField([field({ name: 'search_user' }), field({ name: 'userid' })])).toBe(1);
  });
});

describe('idFieldState', () => {
  test('아이디 칸이 없으면 missing', () => {
    expect(idFieldState(null)).toEqual({ state: 'missing', value: '' });
  });

  test('비었거나 공백뿐이면 empty', () => {
    expect(idFieldState('')).toEqual({ state: 'empty', value: '' });
    expect(idFieldState('   ')).toEqual({ state: 'empty', value: '' });
  });

  test('값이 있으면 found, 앞뒤 공백은 뺀다', () => {
    expect(idFieldState(' hoseung ')).toEqual({ state: 'found', value: 'hoseung' });
  });
});
