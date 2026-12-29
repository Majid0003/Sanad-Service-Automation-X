const ADMIN_CONTACT_PHONE = "96896633669";
const TRIAL_DAYS = 30;

function getOfficeBrand() {
  const raw = localStorage.getItem('sanad_x_office_brand');
  const now = Date.now();
  if (raw) return JSON.parse(raw);
  const initial = {
    office_name: 'مركز سند للخدمات الذكية',
    office_cr: '',
    office_phone: '',
    expiry_ts: now + (TRIAL_DAYS * 86400000),
    is_paid: false
  };
  localStorage.setItem('sanad_x_office_brand', JSON.stringify(initial));
  return initial;
}

function getDaysRemaining() {
  const b = getOfficeBrand();
  const diff = (b.expiry_ts || 0) - Date.now();
  return Math.max(0, Math.ceil(diff / 86400000));
}

function isSubscriptionActive() {
  return getDaysRemaining() > 0;
}

function applyOfficeBrand() {
  const b = getOfficeBrand();
  const titleEl = document.getElementById('brandTitle');
  const subEl = document.getElementById('brandSub');
  if (titleEl) titleEl.innerText = '⚡ ' + b.office_name;

  const days = getDaysRemaining();
  const badge = days > 0
    ? (b.is_paid ? ' | 🟢 اشتراك فعّال (' + days + ' يوماً)' : ' | 🎁 تجربة مجانية (متبقي ' + days + ' يوماً)')
    : ' | 🔴 انتهت التجربة المجانية (تواصل للتفعيل: ' + ADMIN_CONTACT_PHONE + ')';

  if (subEl) {
    subEl.innerText = (b.office_cr ? ('س.ت: ' + b.office_cr) : 'Sanad Service Automation X') + badge;
    subEl.style.color = days > 0 ? '#10b981' : '#f43f5e';
  }
}

function openBrandSettings() {
  const b = getOfficeBrand();
  const name = prompt('اسم مركز سند للخدمات:', b.office_name);
  if (name === null) return;
  const cr = prompt('رقم السجل التجاري للمركز (اختياري):', b.office_cr);
  if (cr === null) return;
  const phone = prompt('رقم هاتف المركز:', b.office_phone);
  if (phone === null) return;

  const updated = {
    office_name: name.trim() || 'مركز سند للخدمات الذكية',
    office_cr: cr.trim(),
    office_phone: phone.trim(),
    expiry_ts: b.expiry_ts || (Date.now() + TRIAL_DAYS * 86400000),
    is_paid: b.is_paid || false
  };
  localStorage.setItem('sanad_x_office_brand', JSON.stringify(updated));
  applyOfficeBrand();
  if (typeof render === 'function') render();
  alert('✅ تم حفظ بيانات المركز بنجاح! المتبقي في فترة التجربة: ' + getDaysRemaining() + ' يوماً.');
}

document.addEventListener('DOMContentLoaded', applyOfficeBrand);
