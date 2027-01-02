const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { setImmediate: flush } = require('node:timers/promises');
const vm = require('node:vm');
const rules = require('../ontology/oman_rules_matrix.json');

function load(file, context) {
  const source = readFileSync(join(__dirname, '..', file), 'utf8');
  return vm.runInContext(source, context, { filename: file });
}

test('missing and invalid expiry dates block required documents without showing NaN', () => {
  const context = vm.createContext({});
  load('engine.js', context);
  for (const expiry_date of ['', null, 'invalid']) {
    const record = context.evaluateRawRecord({
      track: 'INDIVIDUAL', medical_passed: true,
      documents: [{ doc_type: 'SPONSOR_ID', expiry_date }],
      requested_services: ['VEHICLE_INSURANCE_RENEW']
    }, rules);
    assert.equal(record.services[0].status, 'BLOCKED');
    assert.equal(record.alerts.length, 1);
    assert.doesNotMatch(record.alerts[0], /NaN/);
  }
});

test('startup surfaces a failed HTTP response even when the body is valid JSON', async () => {
  const message = { hidden: true };
  let failure;
  const context = vm.createContext({
    applyOfficeBrand() {},
    fetch: async () => Response.json({}, { status: 503 }),
    console: { error: error => { failure = error; } },
    document: { getElementById: () => message }
  });
  load('ui.js', context);
  await load('storage.js', context);
  assert.match(failure.message, /HTTP 503/);
  assert.equal(message.hidden, false);
  assert.ok(message.textContent);
});

test('deleting a record never overwrites unreadable local data', async () => {
  const warnings = [];
  const context = vm.createContext({
    init: async () => {}, showError: assert.fail, confirm: () => true,
    alert: message => warnings.push(message), console: { warn() {} },
    localStorage: { getItem: () => '{', setItem: assert.fail }
  });
  await load('storage.js', context);
  context.deleteLocal('example');
  assert.equal(warnings.length, 1);
});

function ocrForm(respond, modalTrack = 'CORPORATE') {
  const status = { style: {} }, requests = [];
  const fields = { ocrStatus: status };
  for (const id of ['cName', 'cCR', 'iName', 'iCivil', 'iWorker']) fields[id] = { type: 'text', value: '' };
  for (const id of ['cExpCR', 'cExpTenancy', 'cExpMuni', 'cExpChamber', 'iExpID', 'iExpPass', 'iExpRC']) {
    fields[id] = { type: 'date', value: '2030-01-01' };
  }
  const input = { files: [{ type: 'image/png', data: 'AA==' }], value: 'file.png' };
  const save = { disabled: false };
  const session = new AbortController();
  const context = vm.createContext({
    modalTrack, AbortController, setTimeout, clearTimeout,
    localStorage: { getItem: () => 'mock-key' },
    document: { getElementById: id => fields[id] },
    FileReader: class {
      readAsDataURL(file) {
        this.result = `data:${file.type};base64,${file.data}`;
        this.onload();
      }
    },
    fetch: async (url, options) => {
      const request = new Request(url, options);
      requests.push(request);
      return respond(request, requests.length);
    }
  });
  load('vision_ai.js', context);
  const upload = () => context.processUploadedDocs(input, [save], session.signal);
  return { context, fields, input, requests, save, session, status, upload };
}

function gemini(text) {
  return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
}

function assertReady({ input, save, status }) {
  assert.equal(input.disabled, false);
  assert.equal(input.value, '');
  assert.equal(save.disabled, false);
  assert.doesNotMatch(status.innerText, /جاري قراءة|mock-key/);
}

test('OCR posts the key only in the header and never retries or echoes client errors', async () => {
  for (const status of [400, 401, 403, 404]) {
    const form = ocrForm(() => Response.json({ error: { message: 'Invalid key: mock-key' } }, { status }));
    await form.upload();
    assert.equal(form.requests.length, 1);
    const [request] = form.requests;
    assert.equal(request.method, 'POST');
    assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
    assert.equal(request.headers.get('x-goog-api-key'), 'mock-key');
    const body = await request.text();
    assert.doesNotMatch(body, /mock-key/);
    assert.deepEqual(JSON.parse(body).contents[0].parts[1].inlineData, { mimeType: 'image/png', data: 'AA==' });
    assert.match(form.status.innerText, new RegExp('HTTP ' + status));
    assertReady(form);
  }
});

test('OCR uses one structured company request, preserves missing fields and respects operator edits', async () => {
  const form = ocrForm(() => gemini(JSON.stringify({
    company_name_ar: 'شركة تجريبية', cr_number: '00123', cr_expiry: '2032-02-29',
    tenancy_expiry: null, municipal_expiry: ' null ', chamber_expiry: '2031-04-02', worker_name: 'Other'
  })));
  const { fields, input, save, status } = form;
  input.files.push({ type: '', name: 'sample.pdf', data: 'AQ==' });
  const pending = form.upload();
  assert.equal(input.disabled, true);
  assert.equal(save.disabled, true);
  assert.match(status.innerText, /جاري قراءة 2/);
  fields.cName.value = 'تعديل يدوي';
  await form.upload();
  await pending;
  assert.equal(form.requests.length, 1);
  const { contents, generationConfig } = await form.requests[0].json();
  assert.deepEqual(contents[0].parts.slice(1).map(p => p.inlineData), [
    { mimeType: 'image/png', data: 'AA==' }, { mimeType: 'application/pdf', data: 'AQ==' }
  ]);
  assert.equal(generationConfig.temperature, 0);
  assert.equal(generationConfig.responseMimeType, 'application/json');
  const schema = generationConfig.responseSchema;
  assert.equal(schema.type, 'OBJECT');
  assert.deepEqual(Object.keys(schema.properties), [
    'company_name_ar', 'cr_number', 'cr_expiry', 'tenancy_expiry', 'municipal_expiry', 'chamber_expiry'
  ]);
  for (const property of Object.values(schema.properties)) {
    assert.deepEqual(property, { type: 'STRING', nullable: true });
  }
  assert.equal(fields.cName.value, 'تعديل يدوي');
  assert.equal(fields.cCR.value, '00123');
  assert.equal(fields.cExpCR.value, '2032-02-29');
  assert.equal(fields.cExpTenancy.value, '2030-01-01');
  assert.equal(fields.cExpMuni.value, '2030-01-01');
  assert.equal(fields.cExpChamber.value, '2031-04-02');
  assert.equal(fields.iWorker.value, '');
  assert.match(status.innerText, /تلقائياً: 3.*راجع/);
  assertReady(form);
});

test('OCR accepts fenced individual JSON but skips blanks, missing values and impossible dates', async () => {
  const data = JSON.stringify({
    sponsor_name_ar: 'اسم تجريبي', civil_id: ' ', worker_name: 'TEST NAME',
    sponsor_id_expiry: '2031-02-29', passport_expiry: '2032-05-06'
  });
  const form = ocrForm(() => gemini('```json\n' + data + '\n```'), 'INDIVIDUAL');
  const { fields } = form;
  fields.iCivil.value = '0001';
  await form.upload();
  const { generationConfig } = await form.requests[0].json();
  assert.deepEqual(Object.keys(generationConfig.responseSchema.properties), [
    'sponsor_name_ar', 'civil_id', 'sponsor_id_expiry', 'worker_name', 'passport_expiry', 'resident_card_expiry'
  ]);
  assert.equal(fields.iName.value, 'اسم تجريبي');
  assert.equal(fields.iCivil.value, '0001');
  assert.equal(fields.iWorker.value, 'TEST NAME');
  assert.equal(fields.iExpID.value, '2030-01-01');
  assert.equal(fields.iExpPass.value, '2032-05-06');
  assert.equal(fields.iExpRC.value, '2030-01-01');
  assert.match(form.status.innerText, /تلقائياً: 3/);
  assertReady(form);
});

test('OCR resizes before encoding, falls back on Canvas failure and releases image URLs', async () => {
  const form = ocrForm(() => gemini('{}'));
  const { context, input } = form;
  const revoked = [], encodings = [];
  context.URL = { createObjectURL: file => file.data, revokeObjectURL: url => revoked.push(url) };
  context.Image = class {
    async decode() { this.naturalWidth = 1200; this.naturalHeight = 2400; }
  };
  context.document.createElement = () => ({
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toBlob(done, type, quality) {
      encodings.push([this.width, this.height, type, quality]);
      done(encodings.length === 1 ? { type, size: 1, data: 'Ag==' } : null);
    }
  });
  input.files.push({ type: 'image/png', data: 'AQ==' });
  await form.upload();
  const { contents } = await form.requests[0].json();
  assert.deepEqual(encodings[0], [800, 1600, 'image/jpeg', 0.82]);
  assert.deepEqual(contents[0].parts.slice(1).map(p => p.inlineData), [
    { mimeType: 'image/jpeg', data: 'Ag==' }, { mimeType: 'image/png', data: 'AQ==' }
  ]);
  assert.deepEqual(revoked, ['AA==', 'AQ==']);
  assert.match(form.status.innerText, /تلقائياً: 0.*راجع/);
  assertReady(form);
});

test('OCR retries 503 then 429 after 1500 and 3000 ms and applies only the successful result', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const form = ocrForm((request, attempt) => attempt < 3
    ? new Response(null, { status: attempt === 1 ? 503 : 429 })
    : gemini('{"company_name_ar":"شركة تجريبية"}'));
  const pending = form.upload();
  await flush();
  for (const [count, delay] of [[1, 1500], [2, 3000]]) {
    t.mock.timers.tick(delay - 1);
    await flush();
    assert.equal(form.requests.length, count);
    assert.equal(form.input.disabled, true);
    t.mock.timers.tick(1);
    await flush();
  }
  await pending;
  assert.equal(form.requests.length, 3);
  t.mock.timers.tick(20000);
  assert.ok(form.requests.every(request => !request.signal.aborted));
  assert.equal(form.fields.cName.value, 'شركة تجريبية');
  assertReady(form);
});

for (const failure of [503, 429, 'network', 'timeout']) {
  test(`OCR stops after three attempts on ${failure} and restores the form`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const form = ocrForm(({ signal }) => {
      if (failure === 'network') throw new TypeError('Network failure: mock-key');
      if (failure === 'timeout') {
        return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
      }
      return new Response('mock-key', { status: failure });
    });
    const pending = form.upload();
    for (const [index, delay] of [0, 1500, 3000].entries()) {
      t.mock.timers.tick(delay);
      await flush();
      assert.equal(form.requests.length, index + 1);
      const request = form.requests[index];
      assert.doesNotMatch(request.url, /mock-key/);
      assert.equal(request.headers.get('x-goog-api-key'), 'mock-key');
      if (failure === 'timeout') {
        t.mock.timers.tick(19999);
        assert.equal(request.signal.aborted, false);
        t.mock.timers.tick(1);
        assert.equal(request.signal.aborted, true);
        await flush();
      }
    }
    await pending;
    assert.match(form.status.innerText, /مشغول.*بطيء.*بعد قليل/);
    assertReady(form);
  });
}

test('OCR treats malformed results as a safe, non-retryable failure', async () => {
  for (const response of [gemini('{mock-key'), gemini('[]'), Response.json({}), new Response('mock-key')]) {
    const form = ocrForm(() => response);
    await form.upload();
    assert.equal(form.requests.length, 1);
    assert.equal(form.fields.cExpCR.value, '2030-01-01');
    assert.match(form.status.innerText, /❌/);
    assertReady(form);
  }
});

test('cancelling OCR aborts the active request without retries or late form edits', async () => {
  let finish;
  const form = ocrForm(() => new Promise(resolve => { finish = resolve; }));
  const pending = form.upload();
  await flush();
  form.session.abort();
  assert.equal(form.requests[0].signal.aborted, true);
  finish(gemini('{"cr_number":"123"}'));
  await pending;
  assert.equal(form.requests.length, 1);
  assert.equal(form.fields.cCR.value, '');
  assertReady(form);
});
