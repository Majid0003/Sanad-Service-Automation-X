const PAYMENT_INFO = {
  phone_display: "96633669",
  whatsapp_intl: "96896633669",
  recipient_name: "الأخ ماجد السيفي",
  monthly_fee: "29.000 ر.ع",
  yearly_fee: "250.000 ر.ع"
};

function openBillingModal() {
  const b = getOfficeBrand();
  const st = getLockStatus();
  const box = document.getElementById('modalContent');
  box.innerHTML = '';

  const h3 = document.createElement('h3');
  h3.style.cssText = 'margin-top:0;color:var(--gold);text-align:center';
  h3.innerText = '💳 بوابة الاشتراك والتفعيل — Sanad Service Automation X';
  box.appendChild(h3);

  const stDiv = document.createElement('div');
  stDiv.style.cssText = 'text-align:center;padding:10px;border-radius:10px;margin-bottom:14px;font-size:13px;font-weight:700;background:rgba(56,189,248,0.1);border:1px solid var(--border)';
  stDiv.innerText = 'المركز: ' + b.office_name + (b.office_cr ? ' (س.ت: ' + b.office_cr + ')' : ' (يرجى تسجيل السجل التجاري)') + ' — ' + st.label;
  box.appendChild(stDiv);

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-bottom:16px';

  const c1 = document.createElement('div');
  c1.style.cssText = 'background:rgba(4,7,17,0.85);border:1px solid var(--border);padding:16px;border-radius:14px;text-align:center';
  c1.innerHTML = '<div style="color:var(--primary);font-weight:800">الباقة الشهرية (حسب التقويم)</div>' +
    '<div style="font-size:25px;font-weight:900;margin:6px 0">' + PAYMENT_INFO.monthly_fee + '</div>' +
    '<div style="font-size:12px;color:var(--muted);margin-bottom:10px">شاملة Vision AI وجميع الخدمات</div>';
  const b1 = document.createElement('button');
  b1.className = 'btn btn-primary'; b1.style.width = '100%'; b1.style.justifyContent = 'center';
  b1.innerText = '📲 طلب مفتاح الشهر';
  b1.onclick = () => sendTransferReceipt('الباقة الشهرية (29.000 ر.ع)');
  c1.appendChild(b1);

  const c2 = document.createElement('div');
  c2.style.cssText = 'background:linear-gradient(160deg,rgba(245,158,11,0.15),rgba(4,7,17,0.9));border:1px solid var(--gold);padding:16px;border-radius:14px;text-align:center';
  c2.innerHTML = '<div style="color:var(--gold);font-weight:800">الباقة السنوية (365 يوماً)</div>' +
    '<div style="font-size:25px;font-weight:900;margin:6px 0">' + PAYMENT_INFO.yearly_fee + '</div>' +
    '<div style="font-size:12px;color:#10b981;font-weight:700;margin-bottom:10px">توفير 98.000 ر.ع سنوياً</div>';
  const b2 = document.createElement('button');
  b2.className = 'btn btn-wa'; b2.style.width = '100%'; b2.style.justifyContent = 'center';
  b2.innerText = '👑 طلب المفتاح السنوي';
  b2.onclick = () => sendTransferReceipt('الباقة السنوية (250.000 ر.ع)');
  c2.appendChild(b2);

  grid.append(c1, c2);
  box.appendChild(grid);

  const bankDiv = document.createElement('div');
  bankDiv.style.cssText = 'background:rgba(16,185,129,0.08);border:1px dashed #10b981;padding:14px;border-radius:12px;margin-bottom:14px;font-size:13px;line-height:1.8';
  bankDiv.innerHTML = '<strong style="color:#10b981">🏦 طريقة الدفع (التحويل البنكي السريع عبر الهاتف):</strong><br>' +
    '📱 رقم الهاتف للتحويل: <strong style="font-size:15px;color:#fff">' + PAYMENT_INFO.phone_display + '</strong><br>' +
    '👤 اسم المستلم: <strong>' + PAYMENT_INFO.recipient_name + '</strong><br>' +
    '<small style="color:var(--muted)">بعد التحويل، اضغط على زر الباقة أعلاه لإرسال الإيصال واستلام مفتاح التفعيل المشفّر فوراً.</small>';
  box.appendChild(bankDiv);

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px';
  const inp = document.createElement('input');
  inp.id = 'licenseKeyInput'; inp.placeholder = 'أدخل مفتاح التفعيل المشفّر (SNX-...)';
  inp.style.cssText = 'flex:1;min-width:200px;background:rgba(4,7,17,0.9);border:1px solid var(--border);color:#fff;padding:10px;border-radius:10px;font-size:13px';
  const actBtn = document.createElement('button');
  actBtn.className = 'btn btn-primary'; actBtn.innerText = '🔓 تفعيل المفتاح';
  actBtn.onclick = () => verifyAndActivateKey(document.getElementById('licenseKeyInput').value);
  row.append(inp, actBtn);
  box.appendChild(row);

  const cls = document.createElement('button');
  cls.className = 'btn btn-secondary'; cls.innerText = 'إغلاق'; cls.onclick = closeModal;
  box.appendChild(cls);

  document.getElementById('intakeModal').style.display = 'block';
}

function sendTransferReceipt(plan) {
  const b = getOfficeBrand();
  if (!b.office_cr) {
    alert('⚠️ يرجى كتابة رقم السجل التجاري للمركز أولاً في (⚙️ هوية المكتب) لكي نُصدر لكم مفتاح التفعيل الخاص بكم.');
    openBrandSettings();
    return;
  }
  const msg = "السلام عليكم " + PAYMENT_INFO.recipient_name + "،\nتم تحويل قيمة اشتراك نظام *Sanad Service Automation X*:\n\n" +
    "🏛️ *اسم المركز:* " + b.office_name + "\n" +
    "🔢 *السجل التجاري:* " + b.office_cr + "\n" +
    "💎 *الباقة:* " + plan + "\n\n" +
    "يرجى تزويدي بمفتاح التفعيل المشفّر.";
  const waHost = "https://wa." + "me/";
  window.open(waHost + PAYMENT_INFO.whatsapp_intl + "?text=" + encodeURIComponent(msg), '_blank');
}
