function makeField(labelTxt, id, type, val, opts) {
  const wrap = document.createElement('div'); wrap.className = 'form-group';
  const lbl = document.createElement('label'); lbl.innerText = labelTxt; wrap.appendChild(lbl);
  let el;
  if (type === 'select') {
    el = document.createElement('select');
    opts.forEach(o => { const op = document.createElement('option'); op.value = o[0]; op.innerText = o[1]; el.appendChild(op); });
  } else {
    el = document.createElement('input'); el.type = type; el.value = val || '';
  }
  el.id = id; wrap.appendChild(el); return wrap;
}

function makeChecks(boxId, items) {
  const box = document.createElement('div'); box.className = 'srv-grid'; box.id = boxId;
  items.forEach(it => {
    const lbl = document.createElement('label'); lbl.className = 'srv-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = it[0]; cb.checked = !!it[2];
    lbl.append(cb, document.createTextNode(' ' + it[1])); box.appendChild(lbl);
  });
  return box;
}

function openModal() {
  const box = document.getElementById('modalContent'); box.innerHTML = '';
  const h3 = document.createElement('h3'); h3.style.cssText = 'margin-top:0;color:var(--primary)'; h3.innerText = '➕ إدخال وتدقيق معاملة جديدة';
  box.appendChild(h3);

  const sw = document.createElement('div'); sw.className = 'track-switch';
  const bC = document.createElement('button'); bC.id = 'm-btn-CORP'; bC.className = 'track-btn active'; bC.innerText = '🏢 منشأة / مستثمر'; bC.onclick = () => switchModalTrack('CORPORATE');
  const bI = document.createElement('button'); bI.id = 'm-btn-IND'; bI.className = 'track-btn'; bI.innerText = '👤 كفيل فرد / عامل منزل'; bI.onclick = () => switchModalTrack('INDIVIDUAL');
  sw.append(bC, bI); box.appendChild(sw);

  const fCorp = document.createElement('div'); fCorp.id = 'form-CORPORATE';
  const gCorp = document.createElement('div'); gCorp.className = 'form-grid';
  gCorp.append(
    makeField('اسم المنشأة *', 'cName', 'text', ''), makeField('رقم السجل التجاري *', 'cCR', 'text', ''),
    makeField('هاتف العميل', 'cPhone', 'text', '9689'),
    makeField('القطاع', 'cSector', 'select', '', [['construction','المقاولات (15%)'],['retail','التجزئة (20%)'],['tech_services','التقنية (10%)'],['hospitality','الضيافة (15%)'],['foreign_investment','استثمار أجنبي (10%)']]),
    makeField('استثمار أجنبي؟', 'cForeign', 'select', '', [['false','لا'],['true','نعم (قانون السنة الأولى)']]),
    makeField('تاريخ التأسيس', 'cRegDate', 'date', '2026-01-15'), makeField('انتهاء السجل', 'cExpCR', 'date', '2029-01-01'),
    makeField('انتهاء الإيجار', 'cExpTenancy', 'date', '2027-06-01'), makeField('انتهاء البلدي', 'cExpMuni', 'date', '2027-05-01'),
    makeField('انتهاء الغرفة', 'cExpChamber', 'date', '2027-08-01'), makeField('انتهاء الآيبان', 'cExpIban', 'date', '2028-01-01'),
    makeField('العمانيون', 'cOmani', 'number', '2'), makeField('الوافدون', 'cExpat', 'number', '8'),
    makeField('حماية الأجور WPS', 'cWPS', 'select', '', [['true','✅ ملتزم'],['false','❌ غير ملتزم']])
  );
  fCorp.append(gCorp, makeChecks('corpSrvsBox', [['RENEW_MUNICIPAL','تجديد الترخيص البلدي',1],['NEW_WORK_PERMIT','تصريح عمل تجاري',0],['RENEW_CR','تجديد السجل التجاري',0],['BENEFICIARY_REG','تسجيل رقم مستفيد',0]]));

  const fInd = document.createElement('div'); fInd.id = 'form-INDIVIDUAL'; fInd.style.display = 'none';
  const gInd = document.createElement('div'); gInd.className = 'form-grid';
  gInd.append(
    makeField('اسم الكفيل *', 'iName', 'text', ''), makeField('الرقم المدني *', 'iCivil', 'text', ''),
    makeField('هاتف الكفيل', 'iPhone', 'text', '9689'), makeField('اسم العامل / الزائر *', 'iWorker', 'text', 'عاملة منزل'),
    makeField('انتهاء بطاقة الكفيل', 'iExpID', 'date', '2030-01-01'), makeField('انتهاء جواز العامل', 'iExpPass', 'date', '2028-06-01'),
    makeField('انتهاء بطاقة المقيم', 'iExpRC', 'date', '2027-02-01'),
    makeField('الفحص الطبي', 'iMed', 'select', '', [['true','✅ معتمد'],['false','⏳ غير مكتمل']]),
    makeField('الراتب / القرابة', 'iDocsOk', 'select', '', [['true','✅ متوفرة'],['false','❌ غير متوفرة']])
  );
  fInd.append(gInd, makeChecks('indSrvsBox', [['DOMESTIC_WORK_PERMIT','مأذونية عامل منزل',0],['PRE_ARRIVAL_MEDICAL','فحص طبي قبل الوصول',0],['RESIDENT_CARD_RENEW','تجديد بطاقة مقيم',1],['SPONSOR_TRANSFER','تغيير كفيل / نقل',0],['FAMILY_VISIT_VISA','تأشيرة زيارة عائلية',0]]));

  const act = document.createElement('div'); act.style.cssText = 'display:flex;gap:10px;justify-content:flex-end';
  const bCancel = document.createElement('button'); bCancel.className = 'btn btn-secondary'; bCancel.innerText = 'إلغاء'; bCancel.onclick = closeModal;
  const bSave = document.createElement('button'); bSave.className = 'btn btn-primary'; bSave.innerText = '⚡ تدقيق وإضافة للمحفظة'; bSave.onclick = submitNewRecord;
  act.append(bCancel, bSave);
  box.append(fCorp, fInd, act);
  modalTrack = 'CORPORATE';
  document.getElementById('intakeModal').style.display = 'block';
}

function closeModal() { document.getElementById('intakeModal').style.display = 'none'; }
function switchModalTrack(t) {
  modalTrack = t;
  document.getElementById('m-btn-CORP').classList.toggle('active', t === 'CORPORATE');
  document.getElementById('m-btn-IND').classList.toggle('active', t === 'INDIVIDUAL');
  document.getElementById('form-CORPORATE').style.display = t === 'CORPORATE' ? 'block' : 'none';
  document.getElementById('form-INDIVIDUAL').style.display = t === 'INDIVIDUAL' ? 'block' : 'none';
}

function submitNewRecord() {
  let raw = null;
  if (modalTrack === 'CORPORATE') {
    const name = document.getElementById('cName').value.trim(), cr = document.getElementById('cCR').value.trim();
    const srvs = Array.from(document.querySelectorAll('#corpSrvsBox input:checked')).map(c => c.value);
    if (!name || !cr || !srvs.length) { alert('يرجى إدخال اسم المنشأة والسجل التجاري واختيار معاملة.'); return; }
    raw = { track: "CORPORATE", company_id: "LOC-C-" + Date.now(), company_name_ar: name, cr_number: cr, client_phone: document.getElementById('cPhone').value.trim(), sector: document.getElementById('cSector').value, is_foreign_investment: document.getElementById('cForeign').value === 'true', cr_reg_date: document.getElementById('cRegDate').value, documents: [{ doc_type: "CR", expiry_date: document.getElementById('cExpCR').value }, { doc_type: "TENANCY_CONTRACT", expiry_date: document.getElementById('cExpTenancy').value }, { doc_type: "MUNICIPAL_LICENSE", expiry_date: document.getElementById('cExpMuni').value }, { doc_type: "CHAMBER_CERT", expiry_date: document.getElementById('cExpChamber').value }, { doc_type: "IBAN_CERT", expiry_date: document.getElementById('cExpIban').value }], workforce: { omani_count: parseInt(document.getElementById('cOmani').value) || 0, expat_count: parseInt(document.getElementById('cExpat').value) || 0, wps_compliant: document.getElementById('cWPS').value === 'true' }, requested_services: srvs };
  } else {
    const name = document.getElementById('iName').value.trim(), civil = document.getElementById('iCivil').value.trim(), worker = document.getElementById('iWorker').value.trim();
    const srvs = Array.from(document.querySelectorAll('#indSrvsBox input:checked')).map(c => c.value);
    if (!name || !civil || !srvs.length) { alert('يرجى إدخال اسم الكفيل والرقم المدني واختيار معاملة.'); return; }
    const docsOk = document.getElementById('iDocsOk').value === 'true';
    const docs = [{ doc_type: "SPONSOR_ID", expiry_date: document.getElementById('iExpID').value }, { doc_type: "WORKER_PASSPORT", expiry_date: document.getElementById('iExpPass').value }, { doc_type: "VISITOR_PASSPORT", expiry_date: document.getElementById('iExpPass').value }];
    if (docsOk) docs.push({ doc_type: "SALARY_CERT", expiry_date: "2030-01-01" }, { doc_type: "NOC_RELEASE", expiry_date: "2030-01-01" }, { doc_type: "KINSHIP_PROOF", expiry_date: "2030-01-01" });
    raw = { track: "INDIVIDUAL", sponsor_id: "LOC-I-" + Date.now(), sponsor_name_ar: name, civil_id: civil, worker_name: worker || "معاملة فردية", client_phone: document.getElementById('iPhone').value.trim(), resident_card_expiry: document.getElementById('iExpRC').value, medical_passed: document.getElementById('iMed').value === 'true', documents: docs, requested_services: srvs };
  }
  const saved = JSON.parse(localStorage.getItem('sanad_x_v3_records') || '[]');
  saved.unshift(raw); localStorage.setItem('sanad_x_v3_records', JSON.stringify(saved));
  localRecords.unshift(evaluateRawRecord(raw, rulesMatrix));
  selectedIdx = 0; closeModal(); render();
}

function deleteLocal(id) {
  if (!confirm('هل تريد حذف هذا الملف؟')) return;
  const saved = JSON.parse(localStorage.getItem('sanad_x_v3_records') || '[]').filter(r => (r.company_id || r.sponsor_id) !== id);
  localStorage.setItem('sanad_x_v3_records', JSON.stringify(saved));
  localRecords = localRecords.filter(r => r.id !== id); render();
}

function exportDatabase() {
  const a = document.createElement('a');
  a.setAttribute("href", "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(localRecords.concat(serverRecords), null, 2)));
  a.setAttribute("download", "sanad_x_backup_" + new Date().toISOString().slice(0, 10) + ".json");
  document.body.appendChild(a); a.click(); a.remove();
}

init();
