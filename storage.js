function readLocalRecords() {
  try {
    const raw = localStorage.getItem('sanad_x_v3_records');
    if (raw === null) return [];
    const records = JSON.parse(raw);
    if (!Array.isArray(records)) throw new TypeError('Invalid local records');
    return records;
  } catch (error) {
    console.warn('تعذرت قراءة السجلات المحلية.', error.name);
    alert('تعذرت قراءة السجلات المحلية. تم إيقاف التعديل لحماية البيانات المحفوظة.');
    return null;
  }
}

function submitNewRecord() {
  let raw = null;
  if (modalTrack === 'CORPORATE') {
    const name = document.getElementById('cName').value.trim();
    const cr = document.getElementById('cCR').value.trim();
    const srvs = Array.from(document.querySelectorAll('#corpSrvsBox input:checked')).map(c => c.value);
    if (!name || !cr || !srvs.length) { alert('يرجى إدخال اسم المنشأة والسجل التجاري واختيار معاملة.'); return; }
    raw = {
      track: "CORPORATE", company_id: "LOC-C-" + Date.now(), company_name_ar: name, cr_number: cr,
      client_phone: document.getElementById('cPhone').value.trim(), sector: document.getElementById('cSector').value,
      is_foreign_investment: document.getElementById('cForeign').value === 'true', cr_reg_date: document.getElementById('cRegDate').value,
      documents: new Array(
        { doc_type: "CR", expiry_date: document.getElementById('cExpCR').value },
        { doc_type: "TENANCY_CONTRACT", expiry_date: document.getElementById('cExpTenancy').value },
        { doc_type: "MUNICIPAL_LICENSE", expiry_date: document.getElementById('cExpMuni').value },
        { doc_type: "CHAMBER_CERT", expiry_date: document.getElementById('cExpChamber').value },
        { doc_type: "IBAN_CERT", expiry_date: document.getElementById('cExpIban').value }
      ),
      workforce: {
        omani_count: parseInt(document.getElementById('cOmani').value) || 0,
        expat_count: parseInt(document.getElementById('cExpat').value) || 0,
        wps_compliant: document.getElementById('cWPS').value === 'true'
      },
      requested_services: srvs
    };
  } else {
    const name = document.getElementById('iName').value.trim();
    const civil = document.getElementById('iCivil').value.trim();
    const worker = document.getElementById('iWorker').value.trim();
    const srvs = Array.from(document.querySelectorAll('#indSrvsBox input:checked')).map(c => c.value);
    if (!name || !civil || !srvs.length) { alert('يرجى إدخال اسم الكفيل والرقم المدني واختيار معاملة.'); return; }
    const docsOk = document.getElementById('iDocsOk').value === 'true';
    const docs = new Array(
      { doc_type: "SPONSOR_ID", expiry_date: document.getElementById('iExpID').value },
      { doc_type: "WORKER_PASSPORT", expiry_date: document.getElementById('iExpPass').value },
      { doc_type: "VISITOR_PASSPORT", expiry_date: document.getElementById('iExpPass').value }
    );
    if (docsOk) {
      docs.push({ doc_type: "SALARY_CERT", expiry_date: "2030-01-01" });
      docs.push({ doc_type: "NOC_RELEASE", expiry_date: "2030-01-01" });
      docs.push({ doc_type: "KINSHIP_PROOF", expiry_date: "2030-01-01" });
    }
    raw = {
      track: "INDIVIDUAL", sponsor_id: "LOC-I-" + Date.now(), sponsor_name_ar: name, civil_id: civil,
      worker_name: worker || "معاملة فردية", client_phone: document.getElementById('iPhone').value.trim(),
      resident_card_expiry: document.getElementById('iExpRC').value, medical_passed: document.getElementById('iMed').value === 'true',
      documents: docs, requested_services: srvs
    };
  }
  const saved = readLocalRecords();
  if (saved === null) return;
  saved.unshift(raw);
  localStorage.setItem('sanad_x_v3_records', JSON.stringify(saved));
  localRecords.unshift(evaluateRawRecord(raw, rulesMatrix));
  selectedIdx = 0; closeModal(); render();
}

function deleteLocal(id) {
  if (!confirm('هل تريد حذف هذا الملف؟')) return;
  const records = readLocalRecords();
  if (records === null) return;
  const saved = records.filter(r => (r.company_id || r.sponsor_id) !== id);
  localStorage.setItem('sanad_x_v3_records', JSON.stringify(saved));
  localRecords = localRecords.filter(r => r.id !== id);
  render();
}

function exportDatabase() {
  const a = document.createElement('a');
  a.setAttribute("href", "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(localRecords.concat(serverRecords), null, 2)));
  a.setAttribute("download", "sanad_x_backup_" + new Date().toISOString().slice(0, 10) + ".json");
  document.body.appendChild(a); a.click(); a.remove();
}

init().catch(showError);
