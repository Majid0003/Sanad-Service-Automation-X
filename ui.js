async function fetchJson(path) {
  const x = await fetch(path + '?t=' + Date.now());
  if (!x.ok) throw new Error(path + ': HTTP ' + x.status);
  return x.json();
}

function showError(error) {
  console.error(error);
  const message = document.getElementById('loadError');
  message.textContent = 'تعذر تحميل بيانات النظام. يرجى إعادة تحميل الصفحة.';
  message.hidden = false;
}

async function init() {
  applyOfficeBrand();
  const [g, r] = await Promise.all([
    fetchJson('./data/verified_graph.json'),
    fetchJson('./ontology/oman_rules_matrix.json')
  ]);
  rulesMatrix = r;
  serverRecords = g.records || new Array();
  const saved = readLocalRecords();
  localRecords = (saved ?? []).map(raw => evaluateRawRecord(raw, rulesMatrix));
  render();
  document.getElementById('newRecord').disabled = saved === null;
}

function setTrack(t) {
  currentTrack = t; selectedIdx = 0;
  document.querySelectorAll('.track-switch .track-btn').forEach(b => { if (b.id.indexOf('btn-') === 0) b.classList.remove('active'); });
  document.getElementById('btn-' + t).classList.add('active');
  render();
}

function render() {
  const brand = getOfficeBrand();
  const combined = localRecords.concat(serverRecords).sort((a, b) => b.risk_score - a.risk_score);
  document.getElementById('cnt-all').innerText = combined.length;
  document.getElementById('cnt-corp').innerText = combined.filter(r => r.track === 'CORPORATE').length;
  document.getElementById('cnt-ind').innerText = combined.filter(r => r.track === 'INDIVIDUAL').length;
  const q = document.getElementById('searchBox').value.trim().toLowerCase();
  const prio = document.getElementById('prioFilter').value;
  const filtered = combined.filter(r => (currentTrack === 'ALL' || r.track === currentTrack) && (prio === 'ALL' || r.priority === prio) && (!q || r.title_ar.toLowerCase().indexOf(q) !== -1 || r.ref_number.indexOf(q) !== -1));

  document.getElementById('kpi-total').innerText = filtered.length;
  document.getElementById('kpi-crit').innerText = filtered.filter(r => r.priority === 'CRITICAL').length;
  document.getElementById('kpi-ready').innerText = filtered.reduce((a, r) => a + r.services.filter(s => s.status === 'READY').length, 0);
  document.getElementById('kpi-rev').innerText = filtered.reduce((a, r) => a + r.quote.total, 0).toFixed(3) + ' ر.ع';

  if (selectedIdx >= filtered.length) selectedIdx = 0;
  const tabsEl = document.getElementById('recordTabs');
  tabsEl.innerHTML = '';
  filtered.forEach((r, i) => {
    const pill = document.createElement('div');
    pill.className = 'pill' + (i === selectedIdx ? ' active' : '');
    pill.onclick = () => { selectedIdx = i; render(); };
    pill.innerText = (r.track === 'CORPORATE' ? '🏢 ' : '👤 ') + r.title_ar;
    tabsEl.appendChild(pill);
  });

  const view = document.getElementById('detailView');
  if (!filtered.length) { view.innerText = 'لا توجد سجلات مطابقة.'; return; }

  const rec = filtered[selectedIdx];
  const footerContact = brand.office_phone ? ('\n📞 للتواصل والاستفسار: ' + brand.office_phone) : '';
  const waText = "السلام عليكم ورحمة الله وبركاته،\nتحية طيبة من *" + brand.office_name + "* 🇴🇲\n\nملخص تدقيق المعاملة:\n📌 *الملف:* " + rec.title_ar + "\n📋 *المتطلبات:* " + (rec.missing_checklist.length ? rec.missing_checklist.join('، ') : "مكتملة ✅") + "\n💰 *الإجمالي المعتمد:* *" + rec.quote.total.toFixed(3) + " ر.ع*" + footerContact;
  const waHost = "https://wa." + "me/";
  const waLink = waHost + rec.client_phone + "?text=" + encodeURIComponent(waText);

  view.innerHTML = '';
  const card = document.createElement('div');
  card.className = 'card';

  const printHeader = document.createElement('div');
  printHeader.style.cssText = 'border-bottom:1px dashed var(--border);padding-bottom:10px;margin-bottom:12px;font-size:12px;color:var(--gold);font-weight:700';
  printHeader.innerText = '🏛️ ' + brand.office_name + (brand.office_cr ? ' (س.ت: ' + brand.office_cr + ')' : '');
  card.appendChild(printHeader);

  const topRow = document.createElement('div');
  topRow.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px';
  const info = document.createElement('div');
  const h2 = document.createElement('h2'); h2.style.margin = '0'; h2.innerText = rec.title_ar;
  const sub = document.createElement('span'); sub.style.cssText = 'color:var(--muted);font-size:13px'; sub.innerText = rec.subtitle_ar;
  info.append(h2, sub);

  const btns = document.createElement('div'); btns.className = 'no-print'; btns.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  const waBtn = document.createElement('a'); waBtn.href = waLink; waBtn.target = '_blank'; waBtn.className = 'btn btn-wa'; waBtn.innerText = '📲 واتساب العميل';
  const prBtn = document.createElement('button'); prBtn.className = 'btn btn-secondary'; prBtn.innerText = '🖨️ طباعة عرض السعر'; prBtn.onclick = () => window.print();
  btns.append(waBtn, prBtn);
  if (rec.is_local) {
    const del = document.createElement('button'); del.className = 'btn btn-del'; del.innerText = '🗑️ حذف'; del.onclick = () => deleteLocal(rec.id);
    btns.appendChild(del);
  }
  topRow.append(info, btns);
  card.appendChild(topRow);

  if (rec.alerts.length) {
    rec.alerts.forEach(a => {
      const al = document.createElement('div');
      al.className = 'alert' + (a.indexOf('⚠️') !== -1 || a.indexOf('⏳') !== -1 ? ' warn' : '');
      al.innerText = a; card.appendChild(al);
    });
  } else {
    const ok = document.createElement('div'); ok.className = 'alert ok'; ok.innerText = '✅ جميع الاشتراطات والوثائق سارية وسليمة 100%.';
    card.appendChild(ok);
  }

  const tbl = document.createElement('table');
  const thead = tbl.createTHead().insertRow();
  new Array('المعاملة والجهة', 'الحالة', 'العوائق', 'رسوم حكومية', 'عمولة سند').forEach(t => { const th = document.createElement('th'); th.innerText = t; thead.appendChild(th); });
  const tbody = tbl.createTBody();
  rec.services.forEach(s => {
    const tr = tbody.insertRow();
    tr.insertCell().innerText = s.service_name_ar + ' (' + s.authority + ')';
    const st = tr.insertCell(); st.className = 'status-' + s.status; st.innerText = s.status === 'READY' ? '✅ جاهزة' : '⛔ موقوفة';
    tr.insertCell().innerText = s.blockers.length ? s.blockers.join(' + ') : 'لا توجد عوائق';
    tr.insertCell().innerText = s.gov_fee_omr.toFixed(3) + ' ر.ع';
    tr.insertCell().innerText = s.sanad_fee_omr.toFixed(3) + ' ر.ع';
  });
  card.appendChild(tbl);

  const qBox = document.createElement('div'); qBox.className = 'quote-box';
  qBox.innerText = '💰 الإجمالي الكلي المستحق: ' + rec.quote.total.toFixed(3) + ' ر.ع  |  (حكومية: ' + rec.quote.gov.toFixed(3) + ' + سند: ' + rec.quote.sanad.toFixed(3) + ' + ضريبة: ' + rec.quote.vat.toFixed(3) + ' + غرامات: ' + rec.quote.fine.toFixed(3) + ')';
  card.appendChild(qBox);
  view.appendChild(card);
}
