/*
 * 카테고리 정의 + 키워드 기반 자동 분류
 * 브라우저(window.BM)와 Node(module.exports) 양쪽에서 사용 가능
 */
(function (root) {
  const CATEGORIES = [
    { id: 'food',      name: '식비',        icon: '🍚', color: '#f97316' },
    { id: 'cafe',      name: '카페/간식',   icon: '☕', color: '#a16207' },
    { id: 'transport', name: '교통',        icon: '🚇', color: '#0ea5e9' },
    { id: 'living',    name: '생활/마트',   icon: '🛒', color: '#22c55e' },
    { id: 'shopping',  name: '쇼핑',        icon: '🛍️', color: '#ec4899' },
    { id: 'housing',   name: '주거/공과금', icon: '🏠', color: '#64748b' },
    { id: 'telecom',   name: '통신',        icon: '📱', color: '#6366f1' },
    { id: 'subscribe', name: '구독',        icon: '🔁', color: '#8b5cf6' },
    { id: 'health',    name: '의료/건강',   icon: '💊', color: '#ef4444' },
    { id: 'culture',   name: '문화/여가',   icon: '🎬', color: '#14b8a6' },
    { id: 'education', name: '교육',        icon: '📚', color: '#0284c7' },
    { id: 'travel',    name: '여행/숙박',   icon: '✈️', color: '#06b6d4' },
    { id: 'gift',      name: '경조사/선물', icon: '🎁', color: '#d946ef' },
    { id: 'beauty',    name: '미용',        icon: '💇', color: '#f472b6' },
    { id: 'etc',       name: '기타',        icon: '📦', color: '#94a3b8' },
    // 간편결제 충전/송금, 오픈뱅킹 이체 등: 실제 소비가 아니고 카드/은행 내역과 중복되기 쉬워서 통계에서 제외
    { id: 'transfer',  name: '이체/충전',   icon: '🔄', color: '#78716c', excluded: true },
    { id: 'income',    name: '수입',        icon: '💰', color: '#16a34a' },
  ];

  // 순서가 중요: 앞에 있는 규칙이 먼저 매칭됨 (구체적인 것 → 일반적인 것)
  const KEYWORDS = {
    income: ['급여', '월급', '상여', '이자입금', '환급', '용돈', '입금'],
    subscribe: ['넷플릭스', 'netflix', '유튜브프리미엄', 'youtube', '디즈니', 'disney', '왓챠', '티빙', 'tving', '웨이브', '쿠팡와우', '멜론', 'melon', '지니뮤직', '스포티파이', 'spotify', '애플뮤직', 'apple.com', 'icloud', '구글원', 'google one', 'chatgpt', 'openai', 'claude', 'anthropic', '네이버플러스', '정기결제', '구독'],
    cafe: ['스타벅스', 'starbucks', '투썸', '이디야', '메가커피', '메가mgc', '컴포즈', '빽다방', '할리스', '폴바셋', '커피빈', '블루보틀', '탐앤탐스', '파스쿠찌', '커피', 'coffee', '카페', 'cafe', '배스킨', '던킨', '파리바게뜨', '뚜레쥬르', '베이커리', '설빙', '공차', '디저트', '도넛'],
    food: ['배달의민족', '배민', '요기요', '쿠팡이츠', '맥도날드', '버거킹', '롯데리아', '맘스터치', 'kfc', '서브웨이', '김밥', '분식', '치킨', 'bbq', 'bhc', '교촌', '굽네', '피자', '도미노', '식당', '한식', '중식', '일식', '양식', '국밥', '고기', '삼겹', '갈비', '족발', '보쌈', '초밥', '스시', '라멘', '우동', '냉면', '짜장', '마라', '떡볶이', '반점', '푸드', '키친', '밥', '면옥', '식육', '포차', '주점', '이자카야', '호프', '맥주', '술집', '뷔페', '아웃백', '빕스', '샐러드', '도시락', '본죽', '토스트', '샌드위치'],
    transport: ['카카오t', '카카오택시', '택시', 'taxi', '티머니', 'tmoney', '캐시비', '교통', '지하철', '버스', '코레일', 'korail', 'ktx', 'srt', '고속버스', '시외버스', '주유', 'gs칼텍스', 'sk에너지', 's-oil', '에쓰오일', '현대오일', '오일뱅크', '주차', '하이패스', '도로공사', '쏘카', '그린카', '따릉이', '타다', '우버'],
    travel: ['대한항공', '아시아나', '제주항공', '진에어', '티웨이', '에어부산', '이스타', '항공', 'airline', '호텔', 'hotel', '모텔', '리조트', '펜션', '게스트하우스', '에어비앤비', 'airbnb', '야놀자', '여기어때', '아고다', 'agoda', '부킹닷컴', 'booking', '익스피디아', '트립닷컴', 'trip.com', '면세점', '여행', '마이리얼트립', '클룩', 'klook'],
    telecom: ['skt', 'sk텔레콤', 'kt ', 'kt통신', 'lgu+', 'lg유플러스', '유플러스', '알뜰폰', '통신요금', '인터넷요금', '휴대폰요금'],
    housing: ['관리비', '월세', '전기요금', '한국전력', '한전', '가스요금', '도시가스', '수도요금', '상하수도', '임대료', '아파트'],
    health: ['병원', '의원', '약국', '치과', '한의원', '내과', '외과', '피부과', '안과', '이비인후과', '정형외과', '소아과', '산부인과', '클리닉', '메디', '헬스', '피트니스', 'pt샵', '필라테스', '요가', '건강'],
    education: ['학원', '교보문고', '영풍문고', 'yes24', '예스24', '알라딘', '서점', '인강', '클래스101', '인프런', '유데미', 'udemy', '강의', '교육', '토익', '학교', '등록금'],
    culture: ['cgv', '메가박스', '롯데시네마', '영화', '공연', '티켓', '인터파크', '멜론티켓', '전시', '박물관', '미술관', '노래방', '코인노래', 'pc방', '피씨방', '볼링', '당구', '스크린골프', '골프', '방탈출', '스팀', 'steam', '닌텐도', 'nintendo', '플레이스테이션', '게임', '놀이공원', '에버랜드', '롯데월드'],
    beauty: ['미용실', '헤어', 'hair', '네일', '올리브영', 'oliveyoung', '화장품', '이니스프리', '아리따움', '바버', '왁싱', '피부관리'],
    gift: ['축의금', '부의금', '조의금', '선물', '꽃집', '플라워', '카카오톡선물', '기프티콘'],
    living: ['이마트', 'emart', '홈플러스', '롯데마트', '코스트코', 'costco', '트레이더스', '노브랜드', '다이소', 'gs25', 'cu ', 'cu편의점', '세븐일레븐', '7-eleven', '이마트24', '미니스톱', '편의점', '마트', '슈퍼', '하나로', '컬리', '마켓컬리', '세탁', '철물', '생활용품'],
    shopping: ['쿠팡', 'coupang', '네이버페이', '네이버쇼핑', '11번가', 'g마켓', '지마켓', '옥션', '위메프', '티몬', 'ssg', '무신사', '29cm', '지그재그', '에이블리', '알리익스프레스', 'aliexpress', '테무', 'temu', '아마존', 'amazon', '백화점', '현대백화점', '신세계', '롯데백화점', '아울렛', '유니클로', '자라', 'zara', 'h&m', '나이키', '아디다스', '애플스토어', '하이마트', '전자랜드', '오늘의집'],
  };

  function normalize(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /**
   * 가맹점명으로 카테고리 추정
   * @param {string} merchant
   * @param {object} learned  { '가맹점명(소문자)': 'categoryId' } 사용자가 수정해서 학습된 규칙
   */
  function guessCategory(merchant, learned) {
    const m = normalize(merchant);
    if (!m) return 'etc';
    if (learned) {
      if (learned[m]) return learned[m];
      // 학습된 규칙 중 부분 일치 (긴 것 우선)
      const keys = Object.keys(learned).sort((a, b) => b.length - a.length);
      for (const k of keys) {
        if (k.length >= 2 && m.includes(k)) return learned[k];
      }
    }
    const padded = m + ' ';
    for (const cat of Object.keys(KEYWORDS)) {
      for (const kw of KEYWORDS[cat]) {
        if (padded.includes(kw.toLowerCase())) return cat;
      }
    }
    // 스크린샷 인식에서 한 글자가 틀린 경우 (배탈의민족 → 배달의민족): 4글자 이상 키워드만 1글자 차이 허용
    for (const cat of Object.keys(KEYWORDS)) {
      for (const kw of KEYWORDS[cat]) {
        const k = kw.toLowerCase();
        if (k.length < 4 || k.trim() !== k) continue;
        for (let i = 0; i + k.length <= m.length; i++) {
          if (oneOff(m.slice(i, i + k.length), k)) return cat;
        }
      }
    }
    return 'etc';
  }

  /**
   * 카카오페이·토스 입출금/충전/송금, 오픈뱅킹 이체처럼
   * 다른 내역과 중복 기록될 가능성이 높은 거래인지 판단
   * @param {string} raw 원문 전체
   * @param {string} merchant 추출된 가맹점명
   */
  const PAY_RE = /(카카오\s*페이|kakao\s*pay|카카오머니|토스(?!트)|toss(?!t)|네이버페이\s*머니|페이코\s*포인트)/i;
  const MOVE_RE = /(입금|출금|입출금|충전|송금|이체|머니|자동충전|잔액이동)/;
  const TRANSFER_MERCHANT_RE = /^(카카오\s*페이(머니)?|kakao\s*pay|토스(페이|머니)?|toss(pay)?|오픈\s*뱅킹.*|타행\s*이체|이체|송금)$/i;
  function isTransfer(raw, merchant) {
    const text = String(raw || '') + ' ' + String(merchant || '');
    if (/급여|월급|상여/.test(text)) return false;   // 월급 입금은 수입으로 유지
    if (/오픈\s*뱅킹|openbanking/i.test(text)) return true;
    if (PAY_RE.test(text) && MOVE_RE.test(text)) return true;
    if (TRANSFER_MERCHANT_RE.test(normalize(merchant))) return true;
    return false;
  }

  /** 같은 길이 문자열이 정확히 한 글자만 다른지 */
  function oneOff(a, b) {
    let d = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
    return d === 1;
  }

  function getCategory(id) {
    return CATEGORIES.find(c => c.id === id) || CATEGORIES.find(c => c.id === 'etc');
  }

  const api = { CATEGORIES, KEYWORDS, guessCategory, getCategory, normalize, isTransfer };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BM = Object.assign(root.BM || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
