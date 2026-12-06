/*
 * 신입생 가입 (`/auth/join`) 회비와 동아리 계좌. 바뀌면 여기를 고치고 웹을
 * 배포한다. 가입 코드는 서버 env(`JOIN_CODE`)에만 있다.
 */

/** 회비 (원). */
export const JOIN_FEE = 25000;

/** 동아리 계좌. 복사 버튼은 계좌번호만 복사한다. */
export const JOIN_BANK = '농협';
export const JOIN_ACCOUNT_NUMBER = '3010276717481';
