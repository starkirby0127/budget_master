const test = require('node:test');
const assert = require('node:assert/strict');
const { parseText } = require('../js/parser.js');
const { guessCategory } = require('../js/categories.js');

const today = new Date(2026, 11, 18); // 2026-12-18
const parse = (t, learned) => parseText(t, { today, learned }).items;

test('신한카드 한 줄 승인 문자', () => {
  const [r] = parse('[Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)12/15 13:20 스타벅스강남점 누적1,234,567원');
  assert.equal(r.date, '2026-12-15');
  assert.equal(r.amount, 12500);
  assert.equal(r.merchant, '스타벅스강남점');
  assert.equal(r.category, 'cafe');
});

test('KB국민카드 여러 줄 승인 문자 2건 연속', () => {
  const items = parse(`KB국민카드1234승인
홍*동님
23,000원 일시불
12/14 19:02
배달의민족
누적512,300원
KB국민카드1234승인
홍*동님
1,450원 일시불
12/15 08:10
티머니
누적513,750원`);
  assert.equal(items.length, 2);
  assert.deepEqual(items.map(i => [i.date, i.amount, i.merchant, i.category]), [
    ['2026-12-14', 23000, '배달의민족', 'food'],
    ['2026-12-15', 1450, '티머니', 'transport'],
  ]);
});

test('승인취소는 음수 금액', () => {
  const [r] = parse('[Web발신] 현대카드 승인취소 홍*동 39,900원 12/10 쿠팡');
  assert.equal(r.amount, -39900);
  assert.equal(r.category, 'shopping');
});

test('자유 형식 여러 줄', () => {
  const items = parse(`12/1 점심 김밥천국 8000원
12/2 카카오T 12,300원
2026-11-30 넷플릭스 17,000`);
  assert.equal(items.length, 3);
  assert.equal(items[0].category, 'food');
  assert.equal(items[1].category, 'transport');
  assert.equal(items[2].date, '2026-11-30');
  assert.equal(items[2].amount, 17000);
  assert.equal(items[2].category, 'subscribe');
});

test('CSV 형식 + 헤더 줄 무시', () => {
  const items = parse(`날짜,가맹점,금액
2026.12.15,이마트 성수점,54200
2026.12.16,CGV 용산,15000`);
  assert.equal(items.length, 2);
  assert.equal(items[0].merchant, '이마트 성수점');
  assert.equal(items[0].category, 'living');
  assert.equal(items[1].category, 'culture');
});

test('급여 입금은 수입', () => {
  const [r] = parse('[Web발신] 카카오뱅크 12/10 입금 3,200,000원 급여 (주)회사 잔액5,000,000원');
  assert.equal(r.type, 'income');
  assert.equal(r.amount, 3200000);
  assert.equal(r.category, 'income');
});

test('1월에 붙여넣은 12월 내역은 작년으로', () => {
  const items = parseText('12/28 스타벅스 5,000원', { today: new Date(2027, 0, 3) }).items;
  assert.equal(items[0].date, '2026-12-28');
});

test('카카오페이·토스 입출금, 오픈뱅킹은 이체/충전으로 분리', () => {
  const items = parse(`12/11 카카오페이 충전 50,000원
[Web발신] 토스 12/12 출금 30,000원 홍길동
12/13 오픈뱅킹 이체 100,000원
[Web발신] 카카오뱅크 12/14 입금 20,000원 카카오페이
12/15 이삭토스트 4,500원
[Web발신] 토스뱅크 체크카드 승인 12/15 스타벅스 5,000원
[Web발신] 토스뱅크 12/10 입금 3,000,000원 급여`);
  assert.deepEqual(items.map(i => i.category), ['transfer', 'transfer', 'transfer', 'transfer', 'food', 'cafe', 'income']);
  assert.deepEqual(items.map(i => i.transfer), [true, true, true, true, false, false, false]);
});

test('학습된 규칙이 키워드보다 우선', () => {
  assert.equal(guessCategory('우리동네헬스장', { '우리동네헬스장': 'culture' }), 'culture');
  assert.equal(guessCategory('스타벅스'), 'cafe');
  assert.equal(guessCategory('알 수 없는 가게'), 'etc');
});

const { parseLines, cleanOcr } = require('../js/parser.js');
const lines = t => parseLines(t, { today }).items;

test('스크린샷: 날짜 소제목을 아래 항목에 적용, 시간/잔액 줄 무시', () => {
  const items = lines(`12월 24일 수요일
스타벅스 강남점 -5,500원
14:20 | 체크카드
배달의민족 -23,000원
19:02  1,234,500원
12월 23일 화요일
카카오T -12,300원
08:10
급여 +3,000,000원`);
  assert.deepEqual(items.map(i => [i.date, i.merchant, i.amount, i.type, i.category]), [
    ['2026-12-24', '스타벅스 강남점', 5500, 'expense', 'cafe'],
    ['2026-12-24', '배달의민족', 23000, 'expense', 'food'],
    ['2026-12-23', '카카오T', 12300, 'expense', 'transport'],
    ['2026-12-23', '급여', 3000000, 'income', 'income'],
  ]);
});

test('스크린샷: 오늘/어제, 가맹점과 금액이 다른 줄', () => {
  const items = lines(`오늘
이마트 성수점
-54,200원
어제
CGV 용산 -15,000원`);
  assert.deepEqual(items.map(i => [i.date, i.merchant, i.amount]), [
    ['2026-12-18', '이마트 성수점', 54200],
    ['2026-12-17', 'CGV 용산', 15000],
  ]);
});

test('OCR 오인식 보정', () => {
  assert.equal(cleanOcr('스 타 벅 스 -5.5O0왼'), '스타벅스 -5,500원');
  assert.equal(cleanOcr('쿠팡 12 , 900원'), '쿠팡 12,900원');
  assert.equal(cleanOcr('12월 24일'), '12월 24일');
});

test('스크린샷: 한 글자 오인식에도 카테고리 추정, 아이콘 잡음 제거', () => {
  assert.equal(guessCategory('배탈의민족'), 'food');
  assert.equal(guessCategory('스타벅쓰'), 'cafe');
  const items = lines(`12월 24일
술 스타벅스 강남점 -5,500원
카카오ㅣ -12,300원`);
  assert.deepEqual(items.map(i => [i.merchant, i.category]), [['스타벅스 강남점', 'cafe'], ['카카오T', 'transport']]);
});
