const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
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

test('OCR posts the document with the API key only in the header', async () => {
  const status = { style: {} };
  let request;
  const context = vm.createContext({
    localStorage: { getItem: () => 'mock-key' },
    document: { getElementById: () => status },
    FileReader: class {
      readAsDataURL() { this.result = 'data:image/png;base64,AA=='; this.onload(); }
    },
    fetch: async (url, options) => {
      request = new Request(url, options);
      return Response.json({ error: { message: 'Invalid key: mock-key' } }, { status: 404 });
    }
  });
  load('vision_ai.js', context);
  await context.processUploadedDocs({ files: [{ type: 'image/png' }] });
  assert.equal(request.method, 'POST');
  assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
  assert.equal(request.headers.get('x-goog-api-key'), 'mock-key');
  const body = await request.text();
  assert.doesNotMatch(body, /mock-key/);
  assert.deepEqual(JSON.parse(body).contents[0].parts[1].inlineData, { mimeType: 'image/png', data: 'AA==' });
  assert.match(status.innerText, /HTTP 404/);
  assert.doesNotMatch(status.innerText, /mock-key/);
});
