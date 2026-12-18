/*
 * 소비 내역 텍스트 파서
 *  - 카드 승인 문자(한 줄/여러 줄), 은행 알림, CSV/엑셀 복사, 자유 형식 한 줄 메모 지원
 *  - 결과: [{ date, amount, type, merchant, category, raw }]
 *      type: 'expense' | 'income'
 *      amount: 지출은 양수, 승인취소(환불)는 음수
 */
(function (root) {
  const cats = (typeof module !== 'undefined' && module.exports)
    ? require('./categories.js')
    : root.BM;

  const HEADER_RE = /\[web발신\]|(카드|뱅크|은행|페이)[^\n]{0,20}?(승인|취소|입금|출금|결제)/i;
  const NOISE_AMOUNT_RE = /(누적|잔액|누계|잔여한도|한도|이용가능|가용)\s*[:：]?\s*-?[\d,]+\s*원?/g;
  const TIME_RE = /(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?(?!\d)/g;

  const DATE_PATTERNS = [
    // 2026-12-15, 2026.12.15, 2026/12/15, 2026년 12월 15일
    { re: /(?<!\d)(20\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})\s*일?(?!\d)/, y: 1, m: 2, d: 3 },
    // 20261215
    { re: /(?<!\d)(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/, y: 1, m: 2, d: 3 },
    // 26.12.15
    { re: /(?<![\d,])(\d{2})[.\-\/](\d{1,2})[.\-\/](\d{1,2})(?![\d,])/, y: 1, m: 2, d: 3, short: true },
    // 12월 15일
    { re: /(\d{1,2})\s*월\s*(\d{1,2})\s*일/, m: 1, d: 2 },
    // 12/15, 12.15, 12-15
    { re: /(?<![\d,.])(\d{1,2})[\/.\-](\d{1,2})(?![\d,]|\.\d)/, m: 1, d: 2 },
  ];

  function pad(n) { return String(n).padStart(2, '0'); }
  function fmt(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }
  function validDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(y, m - 1, d);
    return dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function extractDate(text, today) {
    for (const p of DATE_PATTERNS) {
      const mt = text.match(p.re);
      if (!mt) continue;
      const m = +mt[p.m], d = +mt[p.d];
      let y;
      if (p.y) {
        y = +mt[p.y];
        if (p.short) y += 2000;
      } else {
        // 연도가 없으면 올해로 보고, 오늘보다 7일 이상 미래면 작년으로 처리 (1월에 12월 내역 붙여넣기 등)
        y = today.getFullYear();
        const cand = new Date(y, m - 1, d);
        if (cand - today > 7 * 86400000) y -= 1;
      }
      if (!validDate(y, m, d)) continue;
      return { date: fmt(y, m, d), span: mt[0], guessed: false };
    }
    return { date: fmt(today.getFullYear(), today.getMonth() + 1, today.getDate()), span: null, guessed: true };
  }

  function toNumber(s) { return Number(String(s).replace(/[,\s]/g, '')); }

  function extractAmount(text) {
    // 1) "원"이 붙은 금액 우선
    const won = text.match(/([+-])?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*원/);
    if (won) return { amount: toNumber(won[2]), sign: won[1] || '', span: won[0] };
    // 2) 원이 없으면 날짜/시간을 지운 뒤 금액처럼 보이는 숫자
    const re = /(?<![\d.가-힣A-Za-z*(\[#])([+-])?(\d{1,3}(?:,\d{3})+|\d{3,})(?![\d.,])/;
    const mt = text.match(re);
    if (mt) return { amount: toNumber(mt[2]), sign: mt[1] || '', span: mt[0] };
    return null;
  }

  const DROP_WORD_RE = /(일시불|할부\s*\d*\s*(개월)?|승인취소|승인|취소|결제완료|결제|사용|출금|입금|체크|신용|해외|국내|\[web발신\]|web발신)/gi;

  function extractMerchant(text) {
    let t = text.replace(DROP_WORD_RE, ' ').replace(/[()\[\]{}<>|]/g, ' ');
    const tokens = t.split(/[\s,\t;]+/).filter(Boolean).filter(tok => {
      if (/^[-–—:.~/·]+$/.test(tok)) return false;
      if (/^[\d.,:/\-+]+$/.test(tok)) return false;                // 숫자만
      if (/카드|뱅크|은행/.test(tok)) return false;                  // 카드사/은행명
      if (/^[가-힣A-Za-z]\*+[가-힣A-Za-z]?(님)?$/.test(tok)) return false; // 홍*동 같은 마스킹 이름
      if (/^(님|원|건|잔액|누적)$/.test(tok)) return false;
      return true;
    });
    return tokens.join(' ').replace(/^[-:·\s]+|[-:·\s]+$/g, '').trim();
  }

  function parseRecord(raw, opts) {
    const today = opts.today || new Date();
    let text = raw.replace(/\s+/g, ' ').trim();
    if (!text) return null;

    const isCancel = /취소/.test(text);
    const isIncome = /(입금|급여|월급|상여|환급)/.test(text) && !/(출금|승인|결제)/.test(text);

    text = text.replace(NOISE_AMOUNT_RE, ' ');
    const dt = extractDate(text, today);
    if (dt.span) text = text.replace(dt.span, ' ');
    text = text.replace(TIME_RE, ' ');

    const am = extractAmount(text);
    if (!am || !am.amount) return null;
    text = text.replace(am.span, ' ');

    let type = 'expense';
    let amount = am.amount;
    if (isIncome || am.sign === '+') type = 'income';
    if (isCancel && type === 'expense') amount = -amount;

    const merchant = extractMerchant(text) || '(미상)';
    const transfer = cats.isTransfer(raw, merchant);
    const category = transfer ? 'transfer'
      : type === 'income' ? 'income'
      : cats.guessCategory(merchant, opts.learned);

    return { date: dt.date, dateGuessed: dt.guessed, amount, type, merchant, category, transfer, raw: raw.trim() };
  }

  /** 붙여넣은 텍스트를 거래 단위로 자르기 */
  function splitRecords(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n');
    const blocks = [];
    let cur = [];
    const hasAmount = arr => arr.some(l => /\d[\d,]*\s*원|\d{1,3}(,\d{3})+/.test(l.replace(NOISE_AMOUNT_RE, '')));
    const flush = () => { if (cur.length) blocks.push(cur); cur = []; };

    for (const line of lines) {
      if (!line.trim()) { flush(); continue; }
      if (HEADER_RE.test(line) && hasAmount(cur)) flush();
      cur.push(line);
    }
    flush();

    // 한 블록 안에 "날짜+금액"을 모두 가진 줄이 여러 개면 → 한 줄 = 한 거래
    const out = [];
    for (const b of blocks) {
      const full = b.filter(l => {
        const t = l.replace(NOISE_AMOUNT_RE, ' ');
        const hasDate = DATE_PATTERNS.some(p => p.re.test(t));
        return hasDate && extractAmount(t.replace(TIME_RE, ' '));
      });
      if (b.length > 1 && full.length >= 2 && full.length >= b.length - 1) {
        b.forEach(l => out.push(l));
      } else {
        out.push(b.join('\n'));
      }
    }
    return out;
  }

  /**
   * @param {string} text 붙여넣은 원문
   * @param {{today?: Date, learned?: object}} opts
   */
  function parseText(text, opts = {}) {
    const results = [];
    const failed = [];
    for (const rec of splitRecords(text)) {
      // 헤더 줄(날짜, 금액 등) 처럼 보이는 CSV 첫 줄은 건너뜀
      if (/^\s*(날짜|일자|거래일|date)[\s,\t]/i.test(rec)) continue;
      const r = parseRecord(rec, opts);
      if (r) results.push(r); else failed.push(rec);
    }
    return { items: results, failed };
  }

  const api = { parseText, parseRecord, splitRecords, extractDate, extractAmount, extractMerchant };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BM = Object.assign(root.BM || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
