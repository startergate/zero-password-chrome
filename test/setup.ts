// 테스트는 개발 빌드 기준으로 돈다 (webpack DefinePlugin 의 __DEV__ 대신)
(globalThis as { __DEV__?: boolean }).__DEV__ = true;
