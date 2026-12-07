// 개발 빌드 전용 설정의 저장 위치 (spec §5.1). background 와 popup 이 같이 쓴다.

/** chrome.storage.local 에 둔 개발용 API 주소. 없으면 기본 주소를 쓴다 */
export const DEV_API_BASE_URL_KEY = 'devApiBaseUrl';

/** 팝업에 입력한 API 주소가 쓸 수 있는 형식인지 (http·https 주소). 빈 값은 기본값으로 되돌린다는 뜻이라 허용 */
export function isValidApiBaseUrl(value: string): boolean {
  const url = value.trim();
  if (url === '') return true;
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
