const MONTHLY_MAP = {
  "SNX-K9V4-82M1": { y: 2027, m: 1 },
  "SNX-P3W7-59Q4": { y: 2027, m: 2 },
  "SNX-R8T2-14Z6": { y: 2027, m: 3 },
  "SNX-H5N9-73X8": { y: 2027, m: 4 },
  "SNX-B2J6-41L9": { y: 2027, m: 5 },
  "SNX-F7D3-96C2": { y: 2027, m: 6 },
  "SNX-M4G8-28V5": { y: 2027, m: 7 },
  "SNX-Q6Y1-65K7": { y: 2027, m: 8 },
  "SNX-W9L5-37P3": { y: 2027, m: 9 },
  "SNX-Z1X4-84R9": { y: 2027, m: 10 },
  "SNX-C8E2-52H6": { y: 2027, m: 11 },
  "SNX-V5A9-19N4": { y: 2027, m: 12 }
};

const YEARLY_CODE = "SNX-PRO-94X7-OM27";

function getOfficeBrand() {
  const initial = {
    office_name: 'مركز سند للخدمات الذكية',
    office_cr: '',
    office_phone: '',
    plan_type: 'NONE',
    trial_started_at: null,
    expiry_ts: 0,
    used_keys: new Array()
  };
  try {
    const raw = localStorage.getItem('sanad_x_office_brand');
    if (raw !== null) {
      const brand = JSON.parse(raw);
      if (!brand || typeof brand.office_name !== 'string') throw new TypeError('Invalid office brand');
      return brand;
    }
    localStorage.setItem('sanad_x_office_brand', JSON.stringify(initial));
  } catch (error) {
    console.warn('تعذر تحميل هوية المكتب، سيتم استخدام الهوية الافتراضية.', error.name);
  }
  return initial;
}

function triggerTrialOnFirstUse() {
  const b = getOfficeBrand();
  if (b.plan_type === 'NONE' && !b.trial_started_at) {
    b.plan_type = 'TRIAL';
    b.trial_started_at = Date.now();
    b.expiry_ts = Date.now() + (30 * 86400000);
    localStorage.setItem('sanad_x_office_brand', JSON.stringify(b));
    applyOfficeBrand();
  }
}

function getLockStatus() {
  const b = getOfficeBrand();
  if (b.plan_type === 'NONE') {
    return { active: true, days: 30, label: '🎁 تجربة مجانية جاهزة (تبدأ عند أول معاملة)' };
  }
  const diff = (b.expiry_ts || 0) - Date.now();
  const days = Math.max(0, Math.ceil(diff / 86400000));
  if (days <= 0) {
    return { active: false, days: 0, label: '🔒 انتهت الصلاحية — يرجى تجديد الاشتراك' };
  }
  if (b.plan_type === 'YEARLY') return { active: true, days: days, label: '👑 اشتراك سنوي مفعّل (' + days + ' يوماً)' };
  if (b.plan_type === 'MONTHLY') return { active: true, days: days, label: '🟢 اشتراك شهري مفعّل (' + days + ' يوماً)' };
  return { active: true, days: days, label: '⏳ فترة تجريبية (' + days + ' يوماً متبقية)' };
}

function isSubscriptionActive() {
  return getLockStatus().active;
}

function applyOfficeBrand() {
  const b = getOfficeBrand();
  const st = getLockStatus();
  const titleEl = document.getElementById('brandTitle');
  const subEl = document.getElementById('brandSub');
  if (titleEl) titleEl.innerText = '⚡ ' + b.office_name;
  if (subEl) {
    subEl.innerText = (b.office_cr ? ('س.ت: ' + b.office_cr + ' | ') : '') + st.label;
    subEl.style.color = st.active ? '#10b981' : '#f43f5e';
  }
}

function openBrandSettings() {
  const b = getOfficeBrand();
  const name = prompt('اسم مركز سند للخدمات:', b.office_name);
  if (name === null) return;
  const cr = prompt('رقم السجل التجاري للمركز:', b.office_cr);
  if (cr === null) return;
  const phone = prompt('رقم هاتف المركز:', b.office_phone);
  if (phone === null) return;

  b.office_name = name.trim() || 'مركز سند للخدمات الذكية';
  b.office_cr = cr.trim();
  b.office_phone = phone.trim();
  localStorage.setItem('sanad_x_office_brand', JSON.stringify(b));
  applyOfficeBrand();
  if (typeof render === 'function') render();
  alert('✅ تم حفظ هوية المركز بنجاح.');
}

function verifyAndActivateKey(inputKey) {
  const b = getOfficeBrand();
  const clean = (inputKey || '').trim().toUpperCase();
  const used = b.used_keys || new Array();

  if (used.indexOf(clean) !== -1) {
    alert('❌ هذا الرمز تم تفعيله مسبقاً في هذا الجهاز.');
    return;
  }

  if (MONTHLY_MAP[clean]) {
    const info = MONTHLY_MAP[clean];
    const endOfMonth = new Date(info.y, info.m, 0, 23, 59, 59).getTime();
    if (Date.now() > endOfMonth) {
      alert('⚠️ انتهى الشهر التقويمي الخاص بهذا الرمز (' + info.y + '-' + info.m + '). يرجى طلب رمز الشهر الحالي.');
      return;
    }
    b.plan_type = 'MONTHLY';
    b.expiry_ts = endOfMonth;
    used.push(clean);
    b.used_keys = used;
    localStorage.setItem('sanad_x_office_brand', JSON.stringify(b));
    applyOfficeBrand();
    closeModal();
    alert('✅ تم تفعيل الاشتراك الشهري بنجاح حتى نهاية شهر (' + info.y + '-' + String(info.m).padStart(2, '0') + ')!');
  } else if (clean === YEARLY_CODE) {
    b.plan_type = 'YEARLY';
    b.expiry_ts = Date.now() + (365 * 86400000);
    used.push(clean);
    b.used_keys = used;
    localStorage.setItem('sanad_x_office_brand', JSON.stringify(b));
    applyOfficeBrand();
    closeModal();
    alert('👑 تم تفعيل الاشتراك السنوي بنجاح لمدة 365 يوماً كاملة!');
  } else {
    alert('❌ رمز التفعيل غير صحيح. تأكد من كتابة الرمز كما استلمته من الإدارة.');
  }
}

document.addEventListener('DOMContentLoaded', applyOfficeBrand);
