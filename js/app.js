/* Budget Master — 화면 로직 */
(function () {
  const { Store, CATEGORIES, getCategory, guessCategory, normalize, parseText, parseLines } = window.BM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ---------- 유틸 ----------
  const won = n => Math.round(n || 0).toLocaleString('ko-KR') + '원';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const ymOf = date => date.slice(0, 7);
  const addMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const monthLabel = ym => { const [y, m] = ym.split('-'); return `${y}년 ${+m}월`; };
  const monthDiff = (a, b) => { const [ay, am] = a.split('-').map(Number); const [by, bm] = b.split('-').map(Number); return (by - ay) * 12 + (bm - am); };
  const daysInMonth = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const sum = arr => arr.reduce((a, b) => a + (+b || 0), 0);
  const D = () => Store.data;

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2000);
  }
  function catOptions(selected, withIncome = true) {
    return CATEGORIES.filter(c => withIncome || c.id !== 'income')
      .map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('');
  }
  function learn(merchant, category) {
    const key = normalize(merchant);
    if (!key || key === '(미상)' || category === 'income') return;
    D().learned[key] = category;
  }

  // ---------- 상태 ----------
  const state = {
    month: ymOf(todayStr()),
    planMonth: addMonth(ymOf(todayStr()), 1),
    parsed: [],
  };

  // ---------- 탭 ----------
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]'); if (!b) return;
    $$('#tabs button').forEach(x => x.classList.toggle('active', x === b));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + b.dataset.tab));
    renderAll();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-month-step]');
    if (b) { state.month = addMonth(state.month, +b.dataset.monthStep); renderList(); renderReport(); }
    const p = e.target.closest('[data-plan-step]');
    if (p) { state.planMonth = addMonth(state.planMonth, +p.dataset.planStep); renderPlan(); }
  });

  // ---------- 입력: 붙여넣기 분석 ----------
  const SAMPLE = `[Web발신]
신한카드(1234)승인 홍*동 12,500원(일시불)${new Date().getMonth() + 1}/02 13:20 스타벅스강남점 누적1,234,567원

KB국민카드1234승인
홍*동님
23,000원 일시불
${new Date().getMonth() + 1}/03 19:02
배달의민족
누적512,300원

[Web발신] 현대카드 승인취소 홍*동 39,900원 ${new Date().getMonth() + 1}/04 쿠팡

${new Date().getMonth() + 1}/05 카카오페이 충전 50,000원
${new Date().getMonth() + 1}/05 오픈뱅킹 이체 100,000원
${new Date().getMonth() + 1}/05 카카오T 12,300원
${new Date().getMonth() + 1}/05 점심 김밥천국 8000원
${new Date().getMonth() + 1}/06 CGV 용산 15,000원
${new Date().getMonth() + 1}/07 이마트 성수점 54,200원
${new Date().getMonth() + 1}/08 넷플릭스 17,000원

[Web발신] 카카오뱅크 ${new Date().getMonth() + 1}/10 입금 3,200,000원 급여 잔액5,000,000원`;

  $('#btnSample').onclick = () => { $('#pasteInput').value = SAMPLE; };
  $('#btnClearPaste').onclick = () => { $('#pasteInput').value = ''; $('#lineMode').checked = false; state.parsed = []; renderPreview(); };

  function isDuplicate(it) {
    return D().transactions.some(t => t.date === it.date && t.amount === it.amount && normalize(t.merchant) === normalize(it.merchant));
  }

  $('#btnParse').onclick = () => {
    const text = $('#pasteInput').value;
    if (!text.trim()) return toast('붙여넣은 내용이 없어요');
    const parse = $('#lineMode').checked ? parseLines : parseText;
    const { items, failed } = parse(text, { learned: D().learned });
    // 이체/충전(카카오페이·토스 입출금, 오픈뱅킹)은 중복 가능성이 높아 기본 체크 해제
    state.parsed = items.map(it => ({ ...it, id: Store.uid(), dup: isDuplicate(it), checked: !isDuplicate(it) && !it.transfer, memo: '' }));
    state.failed = failed;
    renderPreview();
    const nT = items.filter(i => i.transfer).length;
    toast(`${items.length}건 인식${nT ? ` (이체/충전 ${nT}건은 아래로 분리)` : ''}${failed.length ? `, ${failed.length}건 실패` : ''}`);
  };

  function renderPreview() {
    const card = $('#previewCard');
    card.hidden = !state.parsed.length && !(state.failed || []).length;
    // 이체/충전 내역은 항상 맨 아래로 (안정 정렬이라 나머지 순서는 유지)
    state.parsed.forEach(p => { p.transfer = p.category === 'transfer'; });
    state.parsed.sort((a, b) => a.transfer - b.transfer);
    const normal = state.parsed.filter(p => !p.transfer);
    const transfers = state.parsed.filter(p => p.transfer);
    $('#previewCount').textContent = state.parsed.length ? `${normal.length}건${transfers.length ? ` + 이체/충전 ${transfers.length}건` : ''}` : '';
    const row = (p, i) => `
        <tr data-i="${i}" class="${p.dup ? 'dup' : ''} ${p.transfer ? 'transfer' : ''}">
          <td><input type="checkbox" data-f="checked" ${p.checked ? 'checked' : ''}></td>
          <td><input type="date" data-f="date" value="${p.date}">${p.dateGuessed ? '<span class="badge warn">날짜없음→오늘</span>' : ''}</td>
          <td><select data-f="type"><option value="expense" ${p.type === 'expense' ? 'selected' : ''}>지출</option><option value="income" ${p.type === 'income' ? 'selected' : ''}>수입</option></select></td>
          <td><input data-f="merchant" value="${esc(p.merchant)}" title="${esc(p.raw)}">${p.dup ? '<span class="badge warn">중복 의심</span>' : ''}${p.amount < 0 ? '<span class="badge">취소/환불</span>' : ''}</td>
          <td class="num"><input type="number" data-f="amount" value="${p.amount}"></td>
          <td><select data-f="category">${catOptions(p.category)}</select></td>
          <td><button class="icon" data-del="${i}" title="빼기">✕</button></td>
        </tr>`;
    $('#previewTable').innerHTML = `
      <thead><tr><th><input type="checkbox" id="chkAll" ${normal.length && normal.every(p => p.checked) ? 'checked' : ''}></th><th>날짜</th><th>구분</th><th>내용</th><th class="num">금액</th><th>카테고리</th><th></th></tr></thead>
      <tbody>${normal.map(p => row(p, state.parsed.indexOf(p))).join('')}</tbody>
      ${transfers.length ? `<tbody class="transfer-group">
        <tr class="group-head"><td><input type="checkbox" id="chkTransfer" ${transfers.every(p => p.checked) ? 'checked' : ''}></td>
          <td colspan="6">🔄 <b>이체/충전 ${transfers.length}건</b> · ${won(sum(transfers.map(p => p.amount)))}
          <div class="hint" style="margin:0">카카오페이·토스 입출금, 오픈뱅킹 이체는 카드/은행 내역과 <b>중복 기록될 가능성이 높아</b> 기본으로 체크 해제했어요. 실제 소비라면 카테고리를 바꾸면 위로 올라갑니다. 저장해도 지출·수입 통계에는 포함되지 않아요.</div></td></tr>
        ${transfers.map(p => row(p, state.parsed.indexOf(p))).join('')}</tbody>` : ''}`;
    const failed = state.failed || [];
    $('#parseFailed').innerHTML = failed.length
      ? `<p class="hint" style="margin-top:.8rem">⚠️ 인식하지 못한 내용 ${failed.length}건 (금액을 찾지 못함): <br>${failed.map(f => `<code>${esc(f.slice(0, 60))}</code>`).join('<br>')}</p>` : '';
  }

  $('#previewTable').addEventListener('change', e => {
    if (e.target.id === 'chkAll') { state.parsed.forEach(p => { if (!p.transfer) p.checked = e.target.checked; }); return renderPreview(); }
    if (e.target.id === 'chkTransfer') { state.parsed.forEach(p => { if (p.transfer) p.checked = e.target.checked; }); return renderPreview(); }
    const tr = e.target.closest('tr[data-i]'); if (!tr) return;
    const p = state.parsed[+tr.dataset.i]; const f = e.target.dataset.f;
    if (f === 'checked') p.checked = e.target.checked;
    else if (f === 'amount') p.amount = Number(e.target.value) || 0;
    else if (f === 'type') { p.type = e.target.value; if (p.category === 'transfer') {} else if (p.type === 'income') p.category = 'income'; else if (p.category === 'income') p.category = guessCategory(p.merchant, D().learned); renderPreview(); }
    else if (f === 'category') {
      const wasTransfer = p.category === 'transfer';
      p.category = e.target.value;
      if (p.category === 'income') p.type = 'income';
      else if (p.type === 'income' && p.category !== 'transfer') p.type = 'expense';
      // 이체/충전 그룹에서 실제 소비로 옮기면 자동 체크
      if (wasTransfer && p.category !== 'transfer' && !p.dup) p.checked = true;
      if (!wasTransfer && p.category === 'transfer') p.checked = false;
      // 같은 가맹점은 같이 변경
      state.parsed.forEach(q => { if (normalize(q.merchant) === normalize(p.merchant) && q.type === p.type) q.category = p.category; });
      p.learnIt = true;
      renderPreview();
    } else p[f] = e.target.value;
  });
  $('#previewTable').addEventListener('click', e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    state.parsed.splice(+b.dataset.del, 1); renderPreview();
  });

  $('#btnSaveParsed').onclick = () => {
    const sel = state.parsed.filter(p => p.checked);
    if (!sel.length) return toast('선택된 항목이 없어요');
    sel.forEach(p => {
      if (p.learnIt) learn(p.merchant, p.category);
      D().transactions.push({ id: p.id, date: p.date, amount: p.amount, type: p.type, merchant: p.merchant, category: p.category, memo: p.memo || '' });
    });
    Store.save();
    state.parsed = state.parsed.filter(p => !p.checked);
    state.failed = [];
    if (!state.parsed.length) $('#pasteInput').value = '';
    state.month = ymOf(sel[0].date);
    renderPreview();
    toast(`${sel.length}건 저장 완료`);
  };

  // ---------- 입력: 스크린샷 OCR ----------
  // Tesseract.js(브라우저 내 OCR)를 처음 쓸 때만 CDN에서 불러옴. 이미지는 외부로 전송되지 않음
  const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  let ocrWorker = null;
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.onload = res;
      s.onerror = () => rej(new Error('OCR 라이브러리를 불러오지 못했어요. 인터넷 연결을 확인하세요.'));
      document.head.appendChild(s);
    });
  }
  function ocrProgress(pct, text) {
    $('#ocrStatus').hidden = false;
    $('#ocrBar').style.width = Math.round(pct * 100) + '%';
    $('#ocrText').textContent = text;
  }
  async function getOcrWorker(onLog) {
    if (!window.Tesseract) await loadScript(window.BM_TESSERACT_URL || TESSERACT_URL);
    if (!ocrWorker) {
      ocrWorker = await Tesseract.createWorker(['kor', 'eng'], 1, {
        logger: m => onLog && onLog(m),
        ...(window.BM_TESSERACT_OPTIONS || {}),
      });
      await ocrWorker.setParameters({ preserve_interword_spaces: '1' });
    }
    return ocrWorker;
  }
  /** 인식률을 높이기 위한 전처리: 확대, 흑백, 다크모드면 반전, 대비 강화 */
  async function preprocess(file) {
    const img = await createImageBitmap(file);
    const scale = Math.min(2.5, Math.max(1, 1800 / img.width));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height); const px = d.data;
    let total = 0;
    for (let i = 0; i < px.length; i += 16) total += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const dark = total / (px.length / 16) < 110;
    // 흑백 변환(+다크모드 반전) 후 Otsu 이진화: 연한 회색 글씨(날짜·시간)도 진하게
    const gray = new Uint8Array(px.length / 4);
    const hist = new Array(256).fill(0);
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      let g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (dark) g = 255 - g;
      gray[j] = g; hist[gray[j]]++;
    }
    const n = gray.length; let sumAll = 0;
    for (let k = 0; k < 256; k++) sumAll += k * hist[k];
    let wB = 0, sumB = 0, best = 0, thr = 160;
    for (let k = 0; k < 256; k++) {
      wB += hist[k]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sumB += k * hist[k];
      const mB = sumB / wB, mF = (sumAll - sumB) / wF;
      const between = wB * wF * (mB - mF) ** 2;
      if (between > best) { best = between; thr = k; }
    }
    thr = Math.min(235, thr + 20);   // 배경(흰색)만 남기고 회색 글씨는 검게
    for (let i = 0, j = 0; i < px.length; i += 4, j++) {
      const v = gray[j] < thr ? Math.round(gray[j] * 0.55) : 255;   // 글씨는 진하게, 경계는 부드럽게
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }
  let ocrBusy = false;
  async function runOcr(files) {
    files = [...files].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    if (ocrBusy) return toast('인식 중이에요. 잠시만 기다려 주세요');
    ocrBusy = true;
    const texts = [];
    try {
      let idx = 0;
      ocrProgress(0, '글자 인식 준비 중… (처음 한 번은 한국어 모델을 받느라 조금 걸려요)');
      const w = await getOcrWorker(m => {
        if (m.status === 'recognizing text') ocrProgress((idx + m.progress) / files.length, `${idx + 1}/${files.length}장 읽는 중… ${Math.round(m.progress * 100)}%`);
        else if (idx === 0 && m.progress != null) ocrProgress(m.progress * 0.1, `준비 중: ${m.status}`);
      });
      for (idx = 0; idx < files.length; idx++) {
        ocrProgress(idx / files.length, `${idx + 1}/${files.length}장 읽는 중…`);
        const canvas = await preprocess(files[idx]);
        const { data } = await w.recognize(canvas);
        texts.push(data.text.trim());
      }
      ocrProgress(1, `${files.length}장 인식 완료 · 아래 결과를 꼭 확인하고 틀린 글자는 고쳐 주세요`);
      const box = $('#pasteInput');
      box.value = (box.value.trim() && $('#lineMode').checked ? box.value.trim() + '\n\n' : '') + texts.join('\n\n');
      $('#lineMode').checked = true;
      $('#btnParse').click();
    } catch (err) {
      console.error(err);
      ocrProgress(0, '⚠️ ' + (err.message || '인식 실패'));
    } finally { ocrBusy = false; }
  }
  $('#shotInput').onchange = e => { runOcr(e.target.files); e.target.value = ''; };
  const drop = $('#shotDrop');
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => runOcr(e.dataTransfer.files));
  document.addEventListener('paste', e => {
    const imgs = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile());
    if (!imgs.length) return;
    e.preventDefault();
    $$('#tabs button').forEach(x => x.classList.toggle('active', x.dataset.tab === 'input'));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-input'));
    runOcr(imgs);
  });

  // ---------- 입력: 직접 입력 ----------
  const mf = $('#manualForm');
  mf.date.value = todayStr();
  mf.merchant.addEventListener('input', () => {
    if (mf.type.value === 'expense') mf.category.value = guessCategory(mf.merchant.value, D().learned);
  });
  mf.type.addEventListener('change', () => { mf.category.value = mf.type.value === 'income' ? 'income' : guessCategory(mf.merchant.value, D().learned); });
  mf.addEventListener('submit', e => {
    e.preventDefault();
    D().transactions.push({
      id: Store.uid(), date: mf.date.value, amount: Number(mf.amount.value), type: mf.type.value,
      merchant: mf.merchant.value.trim(), category: mf.category.value, memo: mf.memo.value.trim(),
    });
    if (mf.type.value === 'expense') learn(mf.merchant.value, mf.category.value);
    Store.save();
    mf.merchant.value = ''; mf.amount.value = ''; mf.memo.value = '';
    toast('추가했어요');
  });

  // ---------- 내역 ----------
  const txOfMonth = ym => D().transactions.filter(t => t.date.startsWith(ym));
  // 이체/충전은 중복 가능성이 높아 지출·수입 통계에서 제외
  const counted = t => t.category !== 'transfer';
  const expenseOf = list => sum(list.filter(t => t.type === 'expense' && counted(t)).map(t => t.amount));
  const incomeOf = list => sum(list.filter(t => t.type === 'income' && counted(t)).map(t => t.amount));
  const transferOf = list => list.filter(t => !counted(t));

  function renderList() {
    $('#listMonthLabel').textContent = monthLabel(state.month);
    const cat = $('#listCategory').value;
    const q = normalize($('#listSearch').value);
    const all = txOfMonth(state.month);
    const list = all.filter(t => (!cat || t.category === cat) && (!q || normalize(t.merchant + ' ' + (t.memo || '')).includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date));
    $('#listSummary').innerHTML = `<span>건수 <b>${list.length}</b></span><span>지출 <b class="neg">${won(expenseOf(list))}</b></span><span>수입 <b class="pos">${won(incomeOf(list))}</b></span>${transferOf(list).length ? `<span title="통계에서 제외">🔄 이체/충전 <b>${transferOf(list).length}건 · ${won(sum(transferOf(list).map(t => t.amount)))}</b> (통계 제외)</span>` : ''}`;
    if (!list.length) { $('#listBody').innerHTML = '<div class="empty">이 달의 내역이 없어요. [입력] 탭에서 붙여넣어 보세요.</div>'; return; }
    const byDate = {};
    list.forEach(t => (byDate[t.date] ||= []).push(t));
    const W = ['일', '월', '화', '수', '목', '금', '토'];
    $('#listBody').innerHTML = Object.keys(byDate).map(date => {
      const items = byDate[date];
      const d = new Date(date + 'T00:00');
      return `<div class="day-group">
        <div class="day-head"><span>${+date.slice(5, 7)}월 ${+date.slice(8)}일 (${W[d.getDay()]})</span><span>${won(expenseOf(items))}</span></div>
        ${items.map(t => {
          const c = getCategory(t.category);
          return `<div class="tx" data-id="${t.id}">
            <div class="ic" title="${c.name}">${c.icon}</div>
            <div class="name">${esc(t.merchant)}${t.memo ? `<div class="memo">${esc(t.memo)}</div>` : ''}</div>
            <div class="amt ${t.type}">${t.type === 'income' ? '+' : ''}${won(t.amount)}</div>
            <select data-cat>${catOptions(t.category)}</select>
            <div><button class="icon" data-edit title="메모">✎</button><button class="icon" data-del title="삭제">🗑</button></div>
          </div>`;
        }).join('')}
      </div>`;
    }).join('');
  }
  $('#listCategory').innerHTML += catOptions('');
  $('#listCategory').onchange = renderList;
  $('#listSearch').oninput = renderList;
  $('#listBody').addEventListener('change', e => {
    if (!e.target.matches('[data-cat]')) return;
    const id = e.target.closest('.tx').dataset.id;
    const t = D().transactions.find(x => x.id === id);
    t.category = e.target.value;
    if (t.category === 'income') t.type = 'income';
    else if (t.category !== 'transfer') t.type = 'expense';
    learn(t.merchant, t.category);
    // 같은 가맹점의 '기타' 내역도 함께 변경
    let n = 0;
    D().transactions.forEach(x => { if (x !== t && x.category === 'etc' && normalize(x.merchant) === normalize(t.merchant)) { x.category = t.category; n++; } });
    Store.save(); renderList();
    toast(n ? `같은 가맹점 ${n}건도 함께 변경했어요` : '카테고리 변경 · 다음부터 자동 분류');
  });
  $('#listBody').addEventListener('click', e => {
    const row = e.target.closest('.tx'); if (!row) return;
    const idx = D().transactions.findIndex(x => x.id === row.dataset.id);
    const t = D().transactions[idx];
    if (e.target.closest('[data-del]')) {
      if (!confirm(`'${t.merchant}' ${won(t.amount)} 내역을 삭제할까요?`)) return;
      D().transactions.splice(idx, 1); Store.save(); renderList();
    } else if (e.target.closest('[data-edit]')) {
      const name = prompt('내용', t.merchant); if (name === null) return;
      const amt = prompt('금액', t.amount); if (amt === null) return;
      const memo = prompt('메모', t.memo || ''); if (memo === null) return;
      Object.assign(t, { merchant: name.trim() || t.merchant, amount: Number(amt) || t.amount, memo: memo.trim() });
      Store.save(); renderList();
    }
  });

  // ---------- 리포트 ----------
  function renderReport() {
    const ym = state.month;
    $('#reportMonthLabel').textContent = monthLabel(ym);
    const list = txOfMonth(ym);
    const exp = expenseOf(list), inc = incomeOf(list);
    const prevExp = expenseOf(txOfMonth(addMonth(ym, -1)));
    const totalBudget = sum(Object.values(D().budgets));
    const diff = exp - prevExp;
    const isThisMonth = ym === ymOf(todayStr());
    const elapsed = isThisMonth ? new Date().getDate() : daysInMonth(ym);
    $('#reportStats').innerHTML = `
      <div class="stat"><div class="label">총 지출</div><div class="value">${won(exp)}</div><div class="sub">전월 대비 <span class="${diff > 0 ? 'neg' : 'pos'}">${diff > 0 ? '▲' : '▼'} ${won(Math.abs(diff))}</span></div></div>
      <div class="stat"><div class="label">총 수입</div><div class="value pos">${won(inc)}</div><div class="sub">저축률 ${inc ? Math.round((inc - exp) / inc * 100) : 0}%</div></div>
      <div class="stat"><div class="label">수입 - 지출</div><div class="value ${inc - exp >= 0 ? 'pos' : 'neg'}">${won(inc - exp)}</div></div>
      <div class="stat"><div class="label">하루 평균 지출</div><div class="value">${won(exp / Math.max(1, elapsed))}</div>${isThisMonth ? `<div class="sub">이 속도면 월말 ${won(exp / elapsed * daysInMonth(ym))}</div>` : ''}</div>
      ${totalBudget ? `<div class="stat"><div class="label">예산 잔여</div><div class="value ${totalBudget - exp >= 0 ? 'pos' : 'neg'}">${won(totalBudget - exp)}</div><div class="sub">예산 ${won(totalBudget)} 중 ${Math.round(exp / totalBudget * 100)}% 사용</div></div>` : ''}`;

    // 카테고리별
    const byCat = {};
    list.filter(t => t.type === 'expense' && counted(t)).forEach(t => byCat[t.category] = (byCat[t.category] || 0) + t.amount);
    const cats = CATEGORIES.filter(c => c.id !== 'income' && !c.excluded && (byCat[c.id] || D().budgets[c.id]))
      .sort((a, b) => (byCat[b.id] || 0) - (byCat[a.id] || 0));
    const maxCat = Math.max(1, ...cats.map(c => Math.max(byCat[c.id] || 0, D().budgets[c.id] || 0)));
    $('#reportCategories').innerHTML = cats.length ? cats.map(c => {
      const v = byCat[c.id] || 0, b = D().budgets[c.id] || 0;
      const over = b && v > b;
      const width = Math.max(0, b ? Math.min(100, v / b * 100) : v / maxCat * 100);
      return `<div class="cat-row">
        <div class="top"><span>${c.icon} ${c.name}</span><b>${won(v)}</b></div>
        <div class="bar ${over ? 'over' : ''}"><span style="width:${width}%;background:${c.color}"></span></div>
        <div class="sub">${b ? `예산 ${won(b)} · ${over ? `<span class="neg">${won(v - b)} 초과</span>` : `${won(b - v)} 남음`}` : `지출의 ${exp ? Math.round(v / exp * 100) : 0}%`}</div>
      </div>`;
    }).join('') : '<div class="empty">데이터 없음</div>';

    // 도넛
    const pos = cats.filter(c => (byCat[c.id] || 0) > 0);
    const posTotal = sum(pos.map(c => byCat[c.id]));
    let acc = 0;
    const stops = pos.map(c => { const s = acc; acc += byCat[c.id] / posTotal * 100; return `${c.color} ${s}% ${acc}%`; });
    $('#reportDonut').innerHTML = pos.length ? `<div class="donut-wrap">
      <div class="donut" style="background:conic-gradient(${stops.join(',')})"></div>
      <div class="legend">${pos.map(c => `<div><i style="background:${c.color}"></i>${c.name} ${Math.round(byCat[c.id] / posTotal * 100)}%</div>`).join('')}</div>
    </div>` : '<div class="empty">데이터 없음</div>';

    // 일별
    const days = daysInMonth(ym);
    const daily = Array(days).fill(0);
    list.filter(t => t.type === 'expense' && counted(t)).forEach(t => daily[+t.date.slice(8) - 1] += t.amount);
    const maxD = Math.max(1, ...daily);
    const [yy, mm] = ym.split('-').map(Number);
    $('#reportDaily').innerHTML = daily.map((v, i) => {
      const wd = new Date(yy, mm - 1, i + 1).getDay();
      return `<div class="col ${wd === 0 || wd === 6 ? 'weekend' : ''}" title="${i + 1}일 ${won(v)}"><span style="height:${Math.max(0, v) / maxD * 100}%"></span><small>${(i + 1) % 5 === 0 || i === 0 ? i + 1 : ''}</small></div>`;
    }).join('');

    // TOP 5
    const byM = {};
    list.filter(t => t.type === 'expense' && counted(t)).forEach(t => { const k = t.merchant; byM[k] = byM[k] || { n: 0, v: 0, c: t.category }; byM[k].n++; byM[k].v += t.amount; });
    const top = Object.entries(byM).sort((a, b) => b[1].v - a[1].v).slice(0, 5);
    $('#reportTop').innerHTML = top.length ? top.map(([k, o], i) => `<div class="list-item"><b>${i + 1}</b><span>${getCategory(o.c).icon}</span><div class="grow">${esc(k)} <span class="muted">${o.n}회</span></div><b>${won(o.v)}</b></div>`).join('') : '<div class="empty">데이터 없음</div>';

    // 6개월 추이
    const months = Array.from({ length: 6 }, (_, i) => addMonth(ym, i - 5));
    const vals = months.map(m => expenseOf(txOfMonth(m)));
    const maxT = Math.max(1, ...vals);
    $('#reportTrend').innerHTML = months.map((m, i) => `<div class="col"><b>${vals[i] ? Math.round(vals[i] / 10000) + '만' : ''}</b><span style="height:${Math.max(0, vals[i]) / maxT * 80}%;${m === ym ? '' : 'opacity:.45'}"></span><small>${+m.slice(5)}월</small></div>`).join('');
  }

  // ---------- 계획 ----------
  function goalTotal(g) { return sum((g.items || []).map(i => i.amount)); }
  function goalActual(g) {
    if (!g.startDate) return 0;
    const end = g.endDate || g.startDate;
    return expenseOf(D().transactions.filter(t => t.date >= g.startDate && t.date <= end));
  }
  /** 특정 달(ym)에 이 목표를 위해 따로 떼어둬야 하는 금액 */
  function goalMonthly(g, ym) {
    const remain = Math.max(0, goalTotal(g) - (g.saved || 0));
    const startYm = ymOf(g.startDate);
    const thisYm = ymOf(todayStr());
    // 지금(이번 달)부터 출발 전달까지 균등 적립. 출발 달이면 남은 금액 전부
    const monthsFromNow = monthDiff(thisYm, startYm);
    if (monthDiff(ym, startYm) < 0) return 0;         // 이미 지난 목표
    if (monthsFromNow <= 0) return ym === startYm ? remain : 0;
    if (monthDiff(ym, startYm) === 0) return 0;        // 출발 달: 이미 모았다고 가정
    return remain / monthsFromNow;
  }

  function renderPlan() {
    const P = state.planMonth;
    $('#planMonthLabel').textContent = monthLabel(P);
    $('#plannedMonthLabel').textContent = monthLabel(P);

    const rec = D().recurring;
    const recTotal = sum(rec.map(r => r.amount));
    const planned = D().planned.filter(p => p.month === P);
    const plannedTotal = sum(planned.map(p => p.amount));
    const goals = D().goals.map(g => ({ g, v: goalMonthly(g, P) })).filter(x => x.v > 0);
    const goalSum = sum(goals.map(x => x.v));

    // 변동 지출 예상: 최근 3개월(완료된 달) 평균 지출 - 고정 지출
    const thisYm = ymOf(todayStr());
    let past = [1, 2, 3].map(i => addMonth(thisYm, -i)).filter(m => txOfMonth(m).length);
    let basis = past.length ? `최근 ${past.length}개월 평균` : '';
    // 지난 달 기록이 없으면 이번 달 기록으로 대신 추정 (이번 달은 진행 중이므로 월말 기준으로 환산)
    let scale = 1;
    if (!past.length && txOfMonth(thisYm).length) {
      past = [thisYm];
      scale = daysInMonth(thisYm) / new Date().getDate();
      basis = '이번 달 기록을 월 기준으로 환산';
    }
    const avgExp = past.length ? sum(past.map(m => expenseOf(txOfMonth(m)))) / past.length * scale : 0;
    const avgInc = past.length ? sum(past.map(m => incomeOf(txOfMonth(m)))) / past.length : 0;
    const variable = Math.max(0, avgExp - recTotal);
    const total = recTotal + plannedTotal + goalSum + variable;
    const income = D().settings.expectedIncome || avgInc;
    const left = income - total;

    $('#planStats').innerHTML = `
      <div class="stat"><div class="label">예상 총 지출</div><div class="value">${won(total)}</div></div>
      <div class="stat"><div class="label">예상 수입</div><div class="value pos">${won(income)}</div><div class="sub">${D().settings.expectedIncome ? '설정값' : past.length ? basis : '설정에서 입력하세요'}</div></div>
      <div class="stat"><div class="label">예상 여유 자금</div><div class="value ${left >= 0 ? 'pos' : 'neg'}">${won(left)}</div><div class="sub">${left < 0 ? '⚠️ 지출 조정이 필요해요' : '추가 저축 가능'}</div></div>`;

    const rows = [
      ['🔁 고정 지출', recTotal, `${rec.length}건`],
      ['📌 예정 지출', plannedTotal, planned.map(p => p.name).join(', ') || '-'],
      ['✈️ 큰 지출 적립/지출', goalSum, goals.map(x => `${x.g.name} ${won(x.v)}`).join(', ') || '-'],
      ['🧾 생활비(변동) 예상', variable, past.length ? `${basis} 지출 ${won(avgExp)} − 고정 지출` : '지난 내역이 쌓이면 자동 계산'],
    ];
    $('#planBreakdown').innerHTML = `<table class="plan-table" style="margin-top:1rem"><tbody>
      ${rows.map(r => `<tr><td>${r[0]}<div class="hint" style="margin:0">${esc(r[2])}</div></td><td class="num">${won(r[1])}</td></tr>`).join('')}
      <tr class="plan-total"><td>합계</td><td class="num">${won(total)}</td></tr></tbody></table>`;

    $('#recurringList').innerHTML = rec.length ? rec.map(r => `<div class="list-item" data-id="${r.id}">
      <span>${getCategory(r.category).icon}</span><div class="grow">${esc(r.name)} <span class="muted">${r.day ? `매달 ${r.day}일` : ''}</span></div>
      <b>${won(r.amount)}</b><button class="icon" data-del-rec>✕</button></div>`).join('') : '<div class="empty">등록된 고정 지출이 없어요</div>';

    $('#plannedList').innerHTML = planned.length ? planned.map(p => `<div class="list-item" data-id="${p.id}">
      <span>${getCategory(p.category).icon}</span><div class="grow">${esc(p.name)}</div>
      <b>${won(p.amount)}</b><button class="icon" data-del-plan>✕</button></div>`).join('') : '<div class="empty">예정된 지출이 없어요</div>';

    renderGoals();
  }

  function renderGoals() {
    const now = new Date(todayStr() + 'T00:00');
    const thisYm = ymOf(todayStr());
    $('#goalList').innerHTML = D().goals.length ? D().goals
      .slice().sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map(g => {
        const total = goalTotal(g), saved = g.saved || 0, remain = Math.max(0, total - saved);
        const dday = Math.ceil((new Date(g.startDate + 'T00:00') - now) / 86400000);
        const months = monthDiff(thisYm, ymOf(g.startDate));
        const actual = goalActual(g);
        const started = dday <= 0;
        const pct = total ? Math.min(100, saved / total * 100) : 0;
        return `<div class="goal" data-id="${g.id}">
          <h3>${esc(g.name)} <span class="dday">${dday > 0 ? `D-${dday}` : dday === 0 ? 'D-DAY' : '완료/진행'}</span></h3>
          <div class="meta">${g.startDate}${g.endDate ? ' ~ ' + g.endDate : ''}</div>
          <div class="row space"><span>모은 돈 ${won(saved)}</span><b>목표 ${won(total)}</b></div>
          <div class="bar"><span style="width:${pct}%;background:var(--good)"></span></div>
          <table><tbody>${(g.items || []).map(i => `<tr><td>${esc(i.name)}</td><td class="num">${won(i.amount)}</td></tr>`).join('')}</tbody></table>
          <div class="need">${remain <= 0 ? '🎉 목표 금액을 다 모았어요!'
            : months > 0 ? `남은 <b>${won(remain)}</b> → 출발 전까지 <b>${months}개월</b>, 매달 <b>${won(remain / months)}</b>씩 모으면 돼요`
            : `부족한 <b>${won(remain)}</b>은 이번 달 생활비에서 나가요`}</div>
          ${started || actual ? `<div class="need">실제 사용 <b>${won(actual)}</b> / 예산 ${won(total)} ${actual > total ? `<span class="neg">(${won(actual - total)} 초과)</span>` : `<span class="pos">(${won(total - actual)} 남음)</span>`}</div>` : ''}
          <div class="actions">
            <button data-goal-save>+ 적립</button>
            <button data-goal-edit>수정</button>
            <button data-goal-del class="danger">삭제</button>
          </div>
        </div>`;
      }).join('') : '<div class="empty">아직 목표가 없어요. 다가오는 여행이나 큰 지출을 등록해 보세요.</div>';
  }

  $('#recurringForm').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    D().recurring.push({ id: Store.uid(), name: f.name.value.trim(), amount: +f.amount.value, day: +f.day.value || null, category: f.category.value });
    Store.save(); f.reset(); f.category.value = 'housing'; renderPlan();
  });
  $('#plannedForm').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    D().planned.push({ id: Store.uid(), month: state.planMonth, name: f.name.value.trim(), amount: +f.amount.value, category: f.category.value });
    Store.save(); f.reset(); f.category.value = 'gift'; renderPlan();
  });
  $('#recurringForm').name.addEventListener('input', e => { $('#recurringForm').category.value = guessCategory(e.target.value, D().learned) === 'etc' ? $('#recurringForm').category.value : guessCategory(e.target.value, D().learned); });
  $('#tab-plan').addEventListener('click', e => {
    const item = e.target.closest('[data-id]'); if (!item) return;
    const id = item.dataset.id;
    if (e.target.closest('[data-del-rec]')) { D().recurring = D().recurring.filter(r => r.id !== id); Store.save(); renderPlan(); }
    if (e.target.closest('[data-del-plan]')) { D().planned = D().planned.filter(r => r.id !== id); Store.save(); renderPlan(); }
    const g = D().goals.find(x => x.id === id); if (!g) return;
    if (e.target.closest('[data-goal-save]')) {
      const v = prompt(`'${g.name}'에 적립할 금액 (빼려면 음수)`, ''); if (!v) return;
      g.saved = Math.max(0, (g.saved || 0) + Number(v.replace(/,/g, ''))); Store.save(); renderPlan();
    }
    if (e.target.closest('[data-goal-edit]')) openGoalDialog(g);
    if (e.target.closest('[data-goal-del]') && confirm(`'${g.name}' 목표를 삭제할까요?`)) { D().goals = D().goals.filter(x => x.id !== id); Store.save(); renderPlan(); }
  });

  // 목표 다이얼로그
  const dlg = $('#goalDialog'), gf = $('#goalForm');
  let editingGoal = null;
  const GOAL_TEMPLATE = [['항공/교통', 0], ['숙소', 0], ['식비', 0], ['관광/입장료', 0], ['쇼핑/기념품', 0], ['예비비', 0]];
  function goalItemRow(name = '', amount = '') {
    return `<div class="goal-item-row"><input name="itemName" placeholder="항목" value="${esc(name)}"><input name="itemAmount" type="number" min="0" placeholder="금액" value="${amount}"><button type="button" class="icon" data-rm-item>✕</button></div>`;
  }
  function openGoalDialog(g) {
    editingGoal = g || null;
    $('#goalDialogTitle').textContent = g ? '목표 수정' : '새 목표';
    gf.name.value = g?.name || '';
    gf.startDate.value = g?.startDate || addMonth(ymOf(todayStr()), 2) + '-01';
    gf.endDate.value = g?.endDate || '';
    gf.saved.value = g?.saved || 0;
    $('#goalItems').innerHTML = (g?.items?.length ? g.items.map(i => [i.name, i.amount]) : GOAL_TEMPLATE).map(([n, a]) => goalItemRow(n, a || '')).join('');
    dlg.showModal();
  }
  $('#btnNewGoal').onclick = () => openGoalDialog();
  $('#btnAddGoalItem').onclick = () => $('#goalItems').insertAdjacentHTML('beforeend', goalItemRow());
  $('#goalItems').addEventListener('click', e => { if (e.target.closest('[data-rm-item]')) e.target.closest('.goal-item-row').remove(); });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'save') return;
    const items = $$('.goal-item-row', gf).map(r => ({ name: r.querySelector('[name=itemName]').value.trim(), amount: +r.querySelector('[name=itemAmount]').value || 0 }))
      .filter(i => i.name && i.amount > 0);
    const data = { name: gf.name.value.trim(), startDate: gf.startDate.value, endDate: gf.endDate.value || '', saved: +gf.saved.value || 0, items };
    if (editingGoal) Object.assign(editingGoal, data);
    else D().goals.push({ id: Store.uid(), ...data });
    Store.save(); renderPlan(); toast('목표 저장 완료');
  });

  // ---------- 설정 ----------
  function renderSettings() {
    const bf = $('#budgetForm');
    bf.expectedIncome.value = D().settings.expectedIncome || '';
    $('#budgetInputs').innerHTML = CATEGORIES.filter(c => c.id !== 'income' && !c.excluded).map(c =>
      `<label>${c.icon} ${c.name}<input type="number" min="0" name="b_${c.id}" value="${D().budgets[c.id] || ''}" placeholder="예산 없음"></label>`).join('');
    const L = Object.entries(D().learned);
    $('#learnedList').innerHTML = L.length ? L.map(([k, v]) => `<div class="list-item" data-k="${esc(k)}"><div class="grow">${esc(k)}</div><span>${getCategory(v).icon} ${getCategory(v).name}</span><button class="icon" data-del-learn>✕</button></div>`).join('')
      : '<p class="hint">카테고리를 직접 바꾸면 여기에 규칙이 쌓입니다.</p>';
  }
  $('#budgetForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    D().settings.expectedIncome = +f.expectedIncome.value || 0;
    D().budgets = {};
    CATEGORIES.forEach(c => { const el = f['b_' + c.id]; if (el && +el.value > 0) D().budgets[c.id] = +el.value; });
    Store.save(); toast('예산 저장 완료');
  });
  $('#learnedList').addEventListener('click', e => {
    const it = e.target.closest('[data-k]'); if (!it || !e.target.closest('[data-del-learn]')) return;
    delete D().learned[it.dataset.k]; Store.save(); renderSettings();
  });
  function download(name, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#btnExportJson').onclick = () => download(`budget_master_${todayStr()}.json`, JSON.stringify(D(), null, 2), 'application/json');
  $('#btnExportCsv').onclick = () => {
    const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const rows = [['날짜', '구분', '카테고리', '내용', '금액', '메모']].concat(
      D().transactions.slice().sort((a, b) => a.date.localeCompare(b.date))
        .map(t => [t.date, t.type === 'income' ? '수입' : '지출', getCategory(t.category).name, t.merchant, t.amount, t.memo]));
    download(`budget_master_${todayStr()}.csv`, '\uFEFF' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
  };
  $('#importFile').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      if (!Array.isArray(obj.transactions)) throw new Error('형식이 올바르지 않아요');
      if (!confirm(`내역 ${obj.transactions.length}건을 불러옵니다. 현재 데이터는 덮어써집니다. 계속할까요?`)) return;
      Store.replace(obj); renderAll(); toast('불러오기 완료');
    } catch (err) { alert('불러오기 실패: ' + err.message); }
    e.target.value = '';
  };
  $('#btnReset').onclick = () => {
    if (!confirm('모든 내역·계획·설정을 삭제합니다. 되돌릴 수 없어요. 계속할까요?')) return;
    Store.reset(); renderAll(); toast('초기화했어요');
  };

  // ---------- 공통 ----------
  $$('.cat-select').forEach(s => { s.innerHTML = catOptions(''); });
  $('#recurringForm').category.value = 'housing';
  $('#plannedForm').category.value = 'gift';
  mf.category.value = 'food';

  function renderAll() {
    renderList(); renderReport(); renderPlan(); renderSettings();
  }
  renderAll();
})();
