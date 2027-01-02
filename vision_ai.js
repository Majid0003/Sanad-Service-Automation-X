function saveApiKey() {
  const key = prompt('أدخل مفتاح Gemini API الخاص بمكتب سند (يُحفظ بأمان في هذا الجهاز فقط):', localStorage.getItem('sanad_x_gemini_key') || '');
  if (key !== null) {
    localStorage.setItem('sanad_x_gemini_key', key.trim());
    alert('✅ تم حفظ مفتاح الذكاء الاصطناعي بنجاح!');
  }
}

const OCR_TRACKS = {
  CORPORATE: {
    fields: {
      company_name_ar: 'cName', cr_number: 'cCR', cr_expiry: 'cExpCR',
      tenancy_expiry: 'cExpTenancy', municipal_expiry: 'cExpMuni', chamber_expiry: 'cExpChamber'
    },
    prompt: 'من السجل التجاري (CR) استخرج اسم المنشأة ورقم السجل وانتهاءه. استخرج انتهاء عقد الإيجار والترخيص البلدي وشهادة غرفة تجارة وصناعة عمان كلّاً من وثيقته.'
  },
  INDIVIDUAL: {
    fields: {
      sponsor_name_ar: 'iName', civil_id: 'iCivil', sponsor_id_expiry: 'iExpID',
      worker_name: 'iWorker', passport_expiry: 'iExpPass', resident_card_expiry: 'iExpRC'
    },
    prompt: 'من البطاقة المدنية للكفيل استخرج اسمه ورقمه المدني وانتهاء بطاقته. من جواز السفر أو بطاقة مقيم للعامل استخرج اسم العامل وتاريخ انتهاء كل وثيقة على حدة. لا تخلط بين الكفيل والعامل.'
  }
};

class OcrError extends Error {}

async function prepareOcrFile(file) {
  if (!file.type?.startsWith('image/')) return file;
  let url, canvas;
  try {
    const image = new Image();
    url = URL.createObjectURL(file);
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) return file;
    const scale = Math.min(1, 1600 / Math.max(width, height));
    if (scale === 1 && file.size <= 256 * 1024 && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return file;
    }

    canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    return jpeg?.size && jpeg.type === 'image/jpeg' ? jpeg : file;
  } catch {
    // Decoding and Canvas support vary by browser; Gemini can still read the original.
    return file;
  } finally {
    if (url) URL.revokeObjectURL(url);
    if (canvas) canvas.width = 0;
  }
}

function readOcrPart(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const mimeType = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'image/jpeg');
    reader.onload = () => resolve({ inlineData: { mimeType, data: reader.result.split(',')[1] } });
    reader.onerror = reader.onabort = () => reject(new OcrError('❌ تعذر فتح أحد المستندات. تحقق من الملفات وحاول مجدداً.'));
    reader.readAsDataURL(file);
  });
}

async function requestOcr(parts, fields, apiKey, signal) {
  const names = Object.keys(fields);
  const body = JSON.stringify({
    contents: [{ parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0,
      responseSchema: {
        type: 'OBJECT',
        properties: Object.fromEntries(names.map(name => [name, { type: 'STRING', nullable: true }])),
        required: names
      }
    }
  });

  for (const delay of [0, 1500, 3000]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    signal?.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    const timeout = setTimeout(abort, 20000);
    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body, signal: controller.signal
      });
      if (response.ok) return await response.json();
      if (response.status !== 503 && response.status !== 429) {
        throw new OcrError('❌ تعذر إتمام طلب Gemini (HTTP ' + response.status + ').');
      }
    } catch (error) {
      const transient = controller.signal.aborted || ['TypeError', 'NetworkError', 'AbortError', 'TimeoutError'].includes(error.name);
      if (signal?.aborted || !transient) throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', abort);
    }
  }
  throw new OcrError('❌ خادم الذكاء الاصطناعي مشغول مؤقتاً أو بطيء الاستجابة. يرجى المحاولة مرة أخرى بعد قليل.');
}

function parseOcrResult(response) {
  const text = response?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text === 'string') {
    const raw = text.trim();
    const fenced = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    const result = JSON.parse(fenced ? fenced[1] : raw);
    if (result && typeof result === 'object' && !Array.isArray(result)) return result;
  }
  throw new OcrError('❌ لم تصل نتيجة صالحة. تأكد من وضوح المستندات وحاول مجدداً.');
}

function fillOcrFields(result, targets) {
  let filled = 0;
  for (const { name, field, initial } of targets) {
    if (typeof result[name] !== 'string' || field.value !== initial) continue;
    const value = result[name].trim();
    if (!value || /^(null|undefined)$/i.test(value)) continue;
    if (field.type === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) continue;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) continue;
    }
    field.value = value;
    filled++;
  }
  return filled;
}

async function processUploadedDocs(inputEl, controls = [], signal) {
  const files = Array.from(inputEl.files || []);
  if (!files.length || inputEl.disabled) return;
  const statusEl = document.getElementById('ocrStatus');
  const enabled = [inputEl, ...controls].filter(control => !control.disabled);
  let color = '#ef4444', message = '';
  statusEl.style.display = 'block';
  try {
    const apiKey = localStorage.getItem('sanad_x_gemini_key');
    if (!apiKey) {
      color = '#f59e0b';
      message = '⚠️ يرجى الضغط على زر (🔑 ضبط مفتاح AI) أولاً لتفعيل التعبئة التلقائية.';
      return;
    }
    enabled.forEach(control => { control.disabled = true; });
    statusEl.style.color = '#38bdf8';
    statusEl.innerText = '⚡ جاري قراءة ' + files.length + ' مستند وتعبئة الخانات تلقائياً...';

    const { fields, prompt } = OCR_TRACKS[modalTrack];
    // Keep the original form and respect edits made while the request is pending.
    const targets = Object.entries(fields).map(([name, id]) => {
      const field = document.getElementById(id);
      return { name, field, initial: field.value };
    });
    const parts = [{
      text: 'استخرج من مستندات سلطنة عمان المرفقة بيانات معاملة واحدة فقط. ' + prompt +
        ' انقل الأسماء العربية والإنجليزية كما طُبعت والأرقام مع الأصفار البادئة. استخدم تواريخ الانتهاء فقط بصيغة YYYY-MM-DD. لا تخمّن: أعد null لكل قيمة مفقودة أو غير واضحة أو متعارضة. أعد JSON فقط.'
    }];
    for (const file of files) {
      signal?.throwIfAborted();
      parts.push(await readOcrPart(await prepareOcrFile(file)));
    }
    const response = await requestOcr(parts, fields, apiKey, signal);
    signal?.throwIfAborted();
    const filled = fillOcrFields(parseOcrResult(response), targets);
    color = filled ? '#10b981' : '#f59e0b';
    message = 'عدد الحقول المعبأة تلقائياً: ' + filled + '. راجع الحقول الفارغة أو غير المؤكدة يدوياً.';
  } catch (error) {
    if (!signal?.aborted) {
      message = error instanceof OcrError ? error.message : '❌ تعذر قراءة المستندات. تحقق من وضوحها وحاول مجدداً.';
    }
  } finally {
    inputEl.value = '';
    enabled.forEach(control => { control.disabled = false; });
    statusEl.style.color = color;
    statusEl.innerText = message;
  }
}
