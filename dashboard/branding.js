function getOfficeBrand() {
  const raw = localStorage.getItem('sanad_x_office_brand');
  return raw ? JSON.parse(raw) : {
    office_name: 'مركز سند للخدمات الذكية',
    office_cr: '',
    office_phone: ''
  };
}

function applyOfficeBrand() {
  const b = getOfficeBrand();
  const titleEl = document.getElementById('brandTitle');
  const subEl = document.getElementById('brandSub');
  if (titleEl) titleEl.innerText = '⚡ ' + b.office_name;
  if (subEl) {
    subEl.innerText = b.office_cr ? ('س.ت: ' + b.office_cr + (b.office_phone ? ' | هاتف: ' + b.office_phone : '')) : 'Sanad Service Automation X';
  }
}

function openBrandSettings() {
  const b = getOfficeBrand();
  const name = prompt('أدخل اسم مركز سند للخدمات (يظهر في الواجهة والفواتير وواتساب):', b.office_name);
  if (name === null) return;
  const cr = prompt('أدخل رقم السجل التجاري للمركز (اختياري):', b.office_cr);
  if (cr === null) return;
  const phone = prompt('أدخل رقم هاتف المركز للتواصل (مثال: 9689XXXXXXX):', b.office_phone);
  if (phone === null) return;

  const updated = {
    office_name: name.trim() || 'مركز سند للخدمات الذكية',
    office_cr: cr.trim(),
    office_phone: phone.trim()
  };
  localStorage.setItem('sanad_x_office_brand', JSON.stringify(updated));
  applyOfficeBrand();
  if (typeof render === 'function') render();
  alert('✅ تم اعتماد هوية (' + updated.office_name + ') بنجاح!');
}

document.addEventListener('DOMContentLoaded', applyOfficeBrand);
