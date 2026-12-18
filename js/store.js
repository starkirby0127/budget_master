/*
 * 데이터 저장소 (localStorage)
 */
(function (root) {
  const KEY = 'budget_master_v1';

  const DEFAULT = () => ({
    transactions: [],   // {id, date, amount, type, merchant, category, memo}
    learned: {},        // 가맹점(소문자) → categoryId
    budgets: {},        // categoryId → 월 예산
    recurring: [],      // {id, name, amount, category, day}  매달 고정 지출
    planned: [],        // {id, month:'YYYY-MM', name, amount, category}  특정 달 예정 지출
    goals: [],          // {id, name, startDate, endDate, saved, items:[{name, amount}]}  여행 등 큰 지출
    settings: { expectedIncome: 0 },
  });

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return DEFAULT();
      return Object.assign(DEFAULT(), JSON.parse(raw));
    } catch (e) {
      console.warn('데이터 불러오기 실패', e);
      return DEFAULT();
    }
  }

  const Store = {
    data: load(),
    uid,
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); }
      catch (e) { alert('저장 실패: 브라우저 저장 공간을 확인하세요.\n' + e.message); }
    },
    replace(obj) { this.data = Object.assign(DEFAULT(), obj); this.save(); },
    reset() { this.data = DEFAULT(); this.save(); },
  };

  root.BM = Object.assign(root.BM || {}, { Store });
})(window);
