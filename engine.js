let rulesMatrix = null, serverRecords = [], localRecords = [], currentTrack = 'ALL', modalTrack = 'CORPORATE', selectedIdx = 0;
const DOC_NAMES = {
  CR: "السجل التجاري", TENANCY_CONTRACT: "عقد الإيجار البلدي", MUNICIPAL_LICENSE: "الترخيص البلدي",
  CHAMBER_CERT: "شهادة الغرفة", IBAN_CERT: "شهادة الآيبان", SPONSOR_ID: "البطاقة المدنية",
  SALARY_CERT: "شهادة الراتب", WORKER_PASSPORT: "جواز العامل", VISITOR_PASSPORT: "جواز الزائر",
  NOC_RELEASE: "عدم ممانعة", KINSHIP_PROOF: "إثبات القرابة"
};

function evaluateRawRecord(raw, rules) {
  const today = new Date();
  const alerts = [];
  let riskScore = 0;
  const docStatus = {};

  raw.documents.forEach(d => {
    const expiry = Date.parse(d.expiry_date);
    const daysLeft = Number.isFinite(expiry) ? Math.ceil((expiry - today) / 86400000) : null;
    const isValid = daysLeft !== null && daysLeft > 0;
    const dname = DOC_NAMES[d.doc_type] || d.doc_type;
    docStatus[d.doc_type] = { doc_name_ar: dname, days_left: daysLeft, is_valid: isValid };
    if (!isValid) {
      riskScore += 50;
      alerts.push(daysLeft === null
        ? "⛔ تاريخ انتهاء مفقود أو غير صالح: " + dname + "."
        : "⛔ وثيقة منتهية: " + dname + " منذ " + Math.abs(daysLeft) + " يوماً.");
    } else if (raw.track === 'CORPORATE' && daysLeft <= rules.warning_threshold_days) {
      riskScore += 20;
      alerts.push("⚠️ تنبيه استباقي: " + dname + " ينتهي خلال " + daysLeft + " يوماً.");
    } else if (raw.track === 'INDIVIDUAL' && d.doc_type.indexOf('PASSPORT') !== -1 && daysLeft < rules.min_passport_days) {
      riskScore += 35;
      alerts.push("⚠️ قاعدة الـ 6 أشهر: " + dname + " صالح لـ " + daysLeft + " يوماً فقط.");
    }
  });

  if (raw.track === 'CORPORATE') {
    const wf = raw.workforce, totalStaff = wf.omani_count + wf.expat_count;
    const actualOman = totalStaff > 0 ? wf.omani_count / totalStaff : 1;
    const reqOman = rules.omanization_quotas[raw.sector] || 0.15;
    let omanOk = actualOman >= reqOman;
    if (raw.is_foreign_investment && raw.cr_reg_date && wf.omani_count === 0) {
      const rem = 365 - Math.floor((today - new Date(raw.cr_reg_date)) / 86400000);
      if (rem <= 0) { riskScore += 60; omanOk = false; alerts.push("🚨 مخالفة الاستثمار الأجنبي: تجاوزت المنشأة سنة بدون توظيف عماني!"); }
      else if (rem <= 45) { riskScore += 35; alerts.push("⏳ عدّاد الاستثمار الأجنبي: متبقي " + rem + " يوماً لتوظيف مواطن عماني."); }
    }
    if (!omanOk) { riskScore += 30; alerts.push("📉 عجز التعمين: الحالية " + (actualOman * 100).toFixed(1) + "% والمطلوبة " + (reqOman * 100).toFixed(1) + "%."); }
    if (!wf.wps_compliant) { riskScore += 40; alerts.push("🚨 إيقاف حماية الأجور (WPS): تأخر الرواتب يعطل معاملات وزارة العمل."); }

    const services = [], missing = [];
    let gov = 0, sanad = 0;
    raw.requested_services.forEach(code => {
      const r = rules.corporate_services[code], blockers = [];
      r.required_valid_docs.forEach(req => {
        if (!docStatus[req] || !docStatus[req].is_valid) {
          const m = "توفير/تجديد (" + (DOC_NAMES[req] || req) + ")";
          blockers.push(m);
          if (missing.indexOf(m) === -1) missing.push(m);
        }
      });
      if (r.requires_omanization && !omanOk) blockers.push("استيفاء شرط التعمين");
      if (r.requires_wps && !wf.wps_compliant) blockers.push("تسوية التزام WPS");
      gov += r.gov_fee_omr; sanad += r.sanad_fee_omr;
      services.push({ service_name_ar: r.name_ar, authority: r.authority, status: blockers.length ? "BLOCKED" : "READY", blockers: blockers, gov_fee_omr: r.gov_fee_omr, sanad_fee_omr: r.sanad_fee_omr });
    });
    const vat = +(sanad * rules.vat_rate).toFixed(3);
    return {
      is_local: true, raw: raw, track: "CORPORATE", id: raw.company_id, ref_number: raw.cr_number,
      title_ar: raw.company_name_ar, subtitle_ar: "سجل تجاري: " + raw.cr_number + " | " + totalStaff + " عمال (" + wf.omani_count + " عماني)",
      client_phone: raw.client_phone, priority: riskScore >= 40 ? "CRITICAL" : (riskScore > 0 ? "WARNING" : "HEALTHY"),
      risk_score: riskScore, alerts: alerts, missing_checklist: missing, services: services,
      quote: { gov: gov, sanad: sanad, vat: vat, fine: 0, total: +(gov + sanad + vat).toFixed(3) }
    };
  } else {
    let fine = 0;
    if (raw.resident_card_expiry) {
      const rcDays = Math.ceil((new Date(raw.resident_card_expiry) - today) / 86400000);
      if (rcDays < 0) {
        fine = Math.ceil(Math.abs(rcDays) / 30) * 10;
        riskScore += 45;
        alerts.push("💸 غرامة تأخير بطاقة مقيم: منتهية منذ " + Math.abs(rcDays) + " يوماً (غرامة: " + fine.toFixed(3) + " ر.ع).");
      }
    }
    if (!raw.medical_passed) { riskScore += 25; alerts.push("🏥 الفحص الطبي: بانتظار اعتماد الفحص الطبي من وزارة الصحة."); }
    const services = [], missing = [];
    let gov = 0, sanad = 0;
    raw.requested_services.forEach(code => {
      const r = rules.individual_services[code], blockers = [];
      r.required_valid_docs.forEach(req => {
        if (!docStatus[req] || !docStatus[req].is_valid) {
          const m = "توفير/تجديد (" + (DOC_NAMES[req] || req) + ")";
          blockers.push(m);
          if (missing.indexOf(m) === -1) missing.push(m);
        } else if (r.requires_valid_passport_180d && req.indexOf('PASSPORT') !== -1 && docStatus[req].days_left < rules.min_passport_days) {
          blockers.push("تجديد " + DOC_NAMES[req] + " (أقل من 6 أشهر)");
        }
      });
      if (r.requires_medical && !raw.medical_passed) blockers.push("إتمام الفحص الطبي");
      gov += r.gov_fee_omr; sanad += r.sanad_fee_omr;
      services.push({ service_name_ar: r.name_ar, authority: r.authority, status: blockers.length ? "BLOCKED" : "READY", blockers: blockers, gov_fee_omr: r.gov_fee_omr, sanad_fee_omr: r.sanad_fee_omr });
    });
    const vat = +(sanad * rules.vat_rate).toFixed(3);
    return {
      is_local: true, raw: raw, track: "INDIVIDUAL", id: raw.sponsor_id, ref_number: raw.civil_id,
      title_ar: raw.sponsor_name_ar + " (" + raw.worker_name + ")",
      subtitle_ar: "الرقم المدني: " + raw.civil_id + " | الفحص الطبي: " + (raw.medical_passed ? "✅ معتمد" : "⏳ غير مكتمل"),
      client_phone: raw.client_phone, priority: riskScore >= 40 ? "CRITICAL" : (riskScore > 0 ? "WARNING" : "HEALTHY"),
      risk_score: riskScore, alerts: alerts, missing_checklist: missing, services: services,
      quote: { gov: gov, sanad: sanad, vat: vat, fine: fine, total: +(gov + sanad + vat + fine).toFixed(3) }
    };
  }
}
