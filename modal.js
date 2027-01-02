function makeField(labelTxt, id, type, val, opts) {
  const wrap = document.createElement('div'); wrap.className = 'form-group';
  const lbl = document.createElement('label'); lbl.innerText = labelTxt; wrap.appendChild(lbl);
  let el;
  if (type === 'select') {
    el = document.createElement('select');
    opts.forEach(o => { const op = document.createElement('option'); op.value = o.v; op.innerText = o.t; el.appendChild(op); });
  } else {
    el = document.createElement('input'); el.type = type; el.value = val || '';
  }
  el.id = id; wrap.appendChild(el); return wrap;
}

function makeChecks(boxId, items) {
  const box = document.createElement('div'); box.className = 'srv-grid'; box.id = boxId;
  items.forEach(it => {
    const lbl = document.createElement('label'); lbl.className = 'srv-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = it.v; cb.checked = !!it.c;
    lbl.append(cb, document.createTextNode(' ' + it.t)); box.appendChild(lbl);
  });
  return box;
}

function openModal() {
  triggerTrialOnFirstUse();
  if (!isSubscriptionActive()) {
    alert('🔒 انتهت صلاحية الفترة التجريبية / الاشتراك. يرجى تجديد الاشتراك للاستمرار.');
    openBillingModal();
    return;
  }

  const box = document.getElementById('modalContent'); box.innerHTML = '';
  const top = document.createElement('div');
  top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap';
  const h3 = document.createElement('h3'); h3.style.cssText = 'margin:0;color:var(--primary)'; h3.innerText = '➕ إدخال وتدقيق معاملة جديدة';
  const kBtn = document.createElement('button'); kBtn.className = 'btn btn-secondary'; kBtn.style.fontSize = '12px'; kBtn.innerText = '🔑 ضبط مفتاح AI'; kBtn.onclick = saveApiKey;
  top.append(h3, kBtn); box.appendChild(top);

  const ocrBox = document.createElement('div');
  ocrBox.style.cssText = 'background:rgba(56,189,248,0.1);border:1px dashed #38bdf8;padding:12px;border-radius:10px;margin-bottom:14px';
  const ocrLbl = document.createElement('label');
  ocrLbl.style.cssText = 'cursor:pointer;font-weight:700;color:#38bdf8;font-size:13px;display:block';
  ocrLbl.innerText = '📎 ارفع المستندات دفعة واحدة (صور أو PDF) لإرسالها إلى Gemini';
  const ocrInp = document.createElement('input');
  ocrInp.type = 'file'; ocrInp.accept = 'image/*,application/pdf,.pdf'; ocrInp.multiple = true; ocrInp.style.marginTop = '8px';
  ocrInp.id = 'ocrFiles'; ocrLbl.htmlFor = ocrInp.id;
  const ocrStat = document.createElement('div');
  ocrStat.setAttribute('role', 'status');
  ocrStat.id = 'ocrStatus'; ocrStat.style.cssText = 'display:none;font-size:12px;margin-top:8px;font-weight:600';
  ocrBox.append(ocrLbl, ocrInp, ocrStat); box.appendChild(ocrBox);

  const sw = document.createElement('div'); sw.className = 'track-switch';
  const bC = document.createElement('button'); bC.id = 'm-btn-CORP'; bC.className = 'track-btn active'; bC.innerText = '🏢 منشأة / مستثمر'; bC.onclick = () => switchModalTrack('CORPORATE');
  const bI = document.createElement('button'); bI.id = 'm-btn-IND'; bI.className = 'track-btn'; bI.innerText = '👤 كفيل فرد / عامل منزل'; bI.onclick = () => switchModalTrack('INDIVIDUAL');
  sw.append(bC, bI); box.appendChild(sw);

  const fCorp = document.createElement('div'); fCorp.id = 'form-CORPORATE';
  const gCorp = document.createElement('div'); gCorp.className = 'form-grid';
  gCorp.append(
    makeField('اسم المنشأة *', 'cName', 'text', ''), makeField('رقم السجل التجاري *', 'cCR', 'text', ''),
    makeField('هاتف العميل', 'cPhone', 'text', '9689'),
    makeField('القطاع', 'cSector', 'select', '', new Array({v:'construction',t:'المقاولات (15%)'},{v:'retail',t:'التجزئة (20%)'},{v:'tech_services',t:'التقنية (10%)'},{v:'hospitality',t:'الضيافة (15%)'},{v:'foreign_investment',t:'استثمار أجنبي (10%)'})),
    makeField('استثمار أجنبي؟', 'cForeign', 'select', '', new Array({v:'false',t:'لا'},{v:'true',t:'نعم (قانون السنة الأولى)'})),
    makeField('تاريخ التأسيس', 'cRegDate', 'date', '2026-01-15'), makeField('انتهاء السجل', 'cExpCR', 'date', '2029-01-01'),
    makeField('انتهاء الإيجار', 'cExpTenancy', 'date', '2027-06-01'), makeField('انتهاء البلدي', 'cExpMuni', 'date', '2027-05-01'),
    makeField('انتهاء الغرفة', 'cExpChamber', 'date', '2027-08-01'), makeField('انتهاء الآيبان', 'cExpIban', 'date', '2028-01-01'),
    makeField('العمانيون', 'cOmani', 'number', '2'), makeField('الوافدون', 'cExpat', 'number', '8'),
    makeField('حماية الأجور WPS', 'cWPS', 'select', '', new Array({v:'true',t:'✅ ملتزم'},{v:'false',t:'❌ غير ملتزم'}))
  );
  fCorp.append(gCorp, makeChecks('corpSrvsBox', new Array(
    {v:'RENEW_MUNICIPAL',t:'تجديد ترخيص بلدي',c:1},
    {v:'NEW_WORK_PERMIT',t:'طلب تصريح عمل تجاري',c:0},
    {v:'RENEW_CR',t:'تجديد سجل تجاري',c:0},
    {v:'BENEFICIARY_REG',t:'تسجيل رقم مستفيد',c:0},
    {v:'TENANCY_AUTH',t:'توثيق عقد إيجار',c:0},
    {v:'VEHICLE_OP_CARD',t:'إصدار / تجديد بطاقة تشغيل مركبة',c:0},
    {v:'ABSCONDING_REPORT_CORP',t:'تسجيل بلاغ ترك عمل (تجاري)',c:0}
  )));

  const fInd = document.createElement('div'); fInd.id = 'form-INDIVIDUAL'; fInd.style.display = 'none';
  const gInd = document.createElement('div'); gInd.className = 'form-grid';
  gInd.append(
    makeField('اسم الكفيل *', 'iName', 'text', ''), makeField('الرقم المدني *', 'iCivil', 'text', ''),
    makeField('هاتف الكفيل', 'iPhone', 'text', '9689'), makeField('اسم العامل / الزائر *', 'iWorker', 'text', 'عاملة منزل'),
    makeField('انتهاء بطاقة الكفيل', 'iExpID', 'date', '2030-01-01'), makeField('انتهاء جواز العامل', 'iExpPass', 'date', '2028-06-01'),
    makeField('انتهاء بطاقة المقيم', 'iExpRC', 'date', '2027-02-01'),
    makeField('الفحص الطبي', 'iMed', 'select', '', new Array({v:'true',t:'✅ معتمد'},{v:'false',t:'⏳ غير مكتمل'})),
    makeField('الراتب / القرابة', 'iDocsOk', 'select', '', new Array({v:'true',t:'✅ متوفرة'},{v:'false',t:'❌ غير متوفرة'}))
  );
  fInd.append(gInd, makeChecks('indSrvsBox', new Array(
    {v:'DOMESTIC_WORK_PERMIT',t:'طلب تصريح عمل خاص',c:0},
    {v:'PRE_ARRIVAL_MEDICAL',t:'التصديق على التقرير الطبي للعمال قبل الوصول',c:0},
    {v:'RESIDENT_CARD_RENEW',t:'تجديد بطاقة مقيم وعمل (عامل)',c:1},
    {v:'SPONSOR_TRANSFER',t:'تغيير الكفيل (نقل خدمات)',c:0},
    {v:'FAMILY_VISIT_VISA',t:'إصدار تأشيرة زيارة عائلية',c:0},
    {v:'ABSCONDING_REPORT_IND',t:'تسجيل بلاغ ترك عمل (خاص) + نشر إعلان جريدة',c:0},
    {v:'VEHICLE_INSURANCE_RENEW',t:'إصدار وثيقة تأمين مركبة',c:0}
  )));

  const act = document.createElement('div'); act.style.cssText = 'display:flex;gap:10px;justify-content:flex-end';
  const bCancel = document.createElement('button'); bCancel.className = 'btn btn-secondary'; bCancel.innerText = 'إلغاء';
  const bSave = document.createElement('button'); bSave.className = 'btn btn-primary'; bSave.innerText = '⚡ تدقيق وإضافة للمحفظة'; bSave.onclick = submitNewRecord;
  const ocrSession = new AbortController();
  ocrInp.onchange = () => processUploadedDocs(ocrInp, [kBtn, bC, bI, bSave], ocrSession.signal);
  bCancel.onclick = () => { ocrSession.abort(); closeModal(); };
  act.append(bCancel, bSave);
  box.append(fCorp, fInd, act);
  modalTrack = 'CORPORATE';
  document.getElementById('intakeModal').style.display = 'block';
}

function closeModal() { document.getElementById('intakeModal').style.display = 'none'; }
function switchModalTrack(t) {
  if (modalTrack !== t) document.getElementById('ocrStatus').style.display = 'none';
  modalTrack = t;
  document.getElementById('m-btn-CORP').classList.toggle('active', t === 'CORPORATE');
  document.getElementById('m-btn-IND').classList.toggle('active', t === 'INDIVIDUAL');
  document.getElementById('form-CORPORATE').style.display = t === 'CORPORATE' ? 'block' : 'none';
  document.getElementById('form-INDIVIDUAL').style.display = t === 'INDIVIDUAL' ? 'block' : 'none';
}
