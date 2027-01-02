function saveApiKey() {
  const key = prompt('أدخل مفتاح Gemini API الخاص بمكتب سند (يُحفظ بأمان في هذا الجهاز فقط):', localStorage.getItem('sanad_x_gemini_key') || '');
  if (key !== null) {
    localStorage.setItem('sanad_x_gemini_key', key.trim());
    alert('✅ تم حفظ مفتاح الذكاء الاصطناعي بنجاح!');
  }
}

async function processUploadedDocs(inputEl) {
  const files = Array.from(inputEl.files || new Array());
  if (!files.length) return;
  const apiKey = localStorage.getItem('sanad_x_gemini_key');
  const statusEl = document.getElementById('ocrStatus');
  statusEl.style.display = 'block';

  if (!apiKey) {
    statusEl.style.color = '#f59e0b';
    statusEl.innerText = '⚠️ يرجى الضغط على زر (🔑 ضبط مفتاح AI) أولاً لتفعيل التعبئة التلقائية من الصور.';
    return;
  }

  statusEl.style.color = '#38bdf8';
  statusEl.innerText = '⚡ جاري قراءة ' + files.length + ' مستند وتعبئة الخانات تلقائياً...';

  try {
    const parts = new Array({
      text: 'أنت خبير تدقيق مستندات حكومية في سلطنة عمان. استخرج البيانات من الصور المرفقة وأعد النتيجة بصيغة JSON فقط بدون أي نص إضافي أو علامات markdown، بالمفاتيح التالية: {"company_name_ar":"","cr_number":"","cr_expiry":"YYYY-MM-DD","tenancy_expiry":"YYYY-MM-DD","municipal_expiry":"YYYY-MM-DD","chamber_expiry":"YYYY-MM-DD","sponsor_name_ar":"","civil_id":"","sponsor_id_expiry":"YYYY-MM-DD","worker_name":"","passport_expiry":"YYYY-MM-DD","resident_card_expiry":"YYYY-MM-DD"}'
    });

    for (const file of files) {
      const b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result.split(',')[1]);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      parts.push({ inlineData: { mimeType: file.type || 'image/jpeg', data: b64 } });
    }

    const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: new Array({ parts: parts }) })
    });

    if (!resp.ok) {
      statusEl.style.color = '#ef4444';
      statusEl.innerText = '❌ تعذر إتمام طلب Gemini (HTTP ' + resp.status + ').';
      return;
    }
    const json = await resp.json();
    const rawText = json.candidates[0].content.parts[0].text.replace(/```json|```/g, '').trim();
    const d = JSON.parse(rawText);

    if (modalTrack === 'CORPORATE') {
      if (d.company_name_ar) document.getElementById('cName').value = d.company_name_ar;
      if (d.cr_number) document.getElementById('cCR').value = d.cr_number;
      if (d.cr_expiry) document.getElementById('cExpCR').value = d.cr_expiry;
      if (d.tenancy_expiry) document.getElementById('cExpTenancy').value = d.tenancy_expiry;
      if (d.municipal_expiry) document.getElementById('cExpMuni').value = d.municipal_expiry;
      if (d.chamber_expiry) document.getElementById('cExpChamber').value = d.chamber_expiry;
    } else {
      if (d.sponsor_name_ar) document.getElementById('iName').value = d.sponsor_name_ar;
      if (d.civil_id) document.getElementById('iCivil').value = d.civil_id;
      if (d.sponsor_id_expiry) document.getElementById('iExpID').value = d.sponsor_id_expiry;
      if (d.worker_name) document.getElementById('iWorker').value = d.worker_name;
      if (d.passport_expiry) document.getElementById('iExpPass').value = d.passport_expiry;
      if (d.resident_card_expiry) document.getElementById('iExpRC').value = d.resident_card_expiry;
    }

    statusEl.style.color = '#10b981';
    statusEl.innerText = '✅ تم استخراج البيانات وتعبئة الخانات تلقائياً بنجاح!';
  } catch (err) {
    statusEl.style.color = '#ef4444';
    statusEl.innerText = '❌ تعذر قراءة المستند، تأكد من صحة مفتاح API ووضوح الصورة.';
  }
}
