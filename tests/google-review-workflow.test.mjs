import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { webcrypto, randomUUID } from 'node:crypto';
import vm from 'node:vm';
import test from 'node:test';
import { reviewHandoffs } from '../ajan-ofisi/office-handoff-model.mjs';
import { edgeSource } from './helpers/edge-source.mjs';

// Real Edge Function handler, isolated from the network and all live credentials.
const source = await readFile(new URL('../supabase/functions/google-business-oauth/index.ts', import.meta.url), 'utf8');
const javascript = await edgeSource(new URL('../supabase/functions/google-business-oauth/index.ts',import.meta.url));
const encoder = new TextEncoder();
const keyBytes = new Uint8Array(32).fill(17);
const iv = new Uint8Array(12).fill(29);
const key = await webcrypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
const encrypted = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode('fixture-refresh'));
const encryptedRefresh = `${Buffer.from(iv).toString('base64')}.${Buffer.from(encrypted).toString('base64')}`;
const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const LOCATION = '13476693615171033693';
const BRANCH = 'branch-google-nilufer';
const TARGET = { account_id: '123', location_id: LOCATION, review_id: 'review-one', branch_id: BRANCH };

function workflowFixture(options = {}) {
  let handler;
  const calls = [], mutations = [], rows = [];
  const policies = [{ connection_id: 'ototr-primary', approver_roles: ['CEO', 'GENERAL_MANAGER', 'GOOGLE_REVIEW_ADMIN', 'MARKETING_DIRECTOR'], admin_user_ids: [], auto_reply_enabled: false, default_sla_hours: 24 }];
  const audit = [];
  const connection = { id: 'ototr-primary', connected_by: OWNER, oauth_client_id: 'fixture-client', refresh_token_encrypted: encryptedRefresh, connected_at: new Date().toISOString() };
  const values = {
    SUPABASE_URL: 'https://fixture.supabase.invalid', SUPABASE_ANON_KEY: 'fixture-public', SUPABASE_SERVICE_ROLE_KEY: 'fixture-server',
    GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.from(keyBytes).toString('base64'), GOOGLE_OAUTH_STATE_SECRET: 'fixture-state-signing',
    GOOGLE_OAUTH_CLIENT_ID: 'fixture-client', GOOGLE_OAUTH_CLIENT_SECRET: 'fixture-secret', GOOGLE_BUSINESS_ADMIN_USER_IDS: options.allowedUsers || '',
  };
  let remote = { reviewId: options.reviewId || 'review-one', name: `accounts/123/locations/${LOCATION}/reviews/${options.reviewId || 'review-one'}`, starRating: 'FIVE', comment: 'Fixture public review', reviewer: { displayName: 'Fixture reviewer' }, createTime: '2026-10-27T00:00:00Z', ...(options.remoteReply ? { reviewReply: { comment: options.remoteReply } } : {}), ...(options.reviewReplyUrl !== undefined ? { reviewReplyUrl: options.reviewReplyUrl } : {}) };
  const state = { putFailure: null, getFailure: null, directNotFound: false, failPublishedWrite: false, failAllWrites: false, failReads: false, beforePut: null, putCount: 0, beforeAI: null, aiCount: 0, aiStatus: 200, aiDraft: null, readTransform: null, listResponse: null, putReplyState: '', putPolicyViolation: '', putResponse: null };

  function query(table) {
    const filters = [];
    let operation = 'select', payload, mode = 'many', maximum = Infinity, offset = 0, ordering;
    const builder = {
      select() { return this; },
      eq(column, value) { filters.push(row => row[column] === value); return this; },
      neq(column, value) { filters.push(row => row[column] !== value); return this; },
      in(column, values) { filters.push(row => values.includes(row[column])); return this; },
      is(column, value) { filters.push(row => row[column] === value); return this; },
      lt(column, value) { filters.push(row => row[column] < value); return this; },
      lte(column, value) { filters.push(row => row[column] <= value); return this; },
      gt(column, value) { filters.push(row => row[column] > value); return this; },
      gte(column, value) { filters.push(row => row[column] >= value); return this; },
      order(column, config = {}) { ordering = { column, ascending: config.ascending !== false }; return this; },
      limit(value) { maximum = value; return this; },
      range(start, end) { offset = start; maximum = end - start + 1; return this; },
      insert(value) { operation = 'insert'; payload = value; return this; },
      update(value) { operation = 'update'; payload = value; return this; },
      upsert(value) { operation = 'upsert'; payload = value; return this; },
      maybeSingle() { mode = 'maybeSingle'; return this; },
      single() { mode = 'single'; return this; },
      then(resolve, reject) { return Promise.resolve().then(execute).then(resolve, reject); },
    };
    function execute() {
      if (table === 'google_review_branch_registry') return { data: [], error: null };
      if (table === 'google_business_connections') return { data: clone(connection), error: null };
      if (table === 'google_review_management_resources' || table === 'app_users') return {data:mode==='many'?[]:null,error:null};
      assert.ok(['google_review_work_items','google_review_targets','google_review_policies','google_review_audit_log','google_review_source_observations'].includes(table), 'Unexpected database table');
      const tableRows = table === 'google_review_source_observations' ? (options.observations || []) : table === 'google_review_policies' ? policies : table === 'google_review_audit_log' ? audit : rows;
      if (operation === 'select' && state.failReads) return { data: null, error: { code: '42P01', message: 'fixture table unavailable' } };
      if (operation !== 'select') {
        mutations.push({ operation, payload: clone(payload) });
        if (state.failAllWrites || (state.failPublishedWrite && payload.status === 'published')) return { data: null, error: { code: 'XX000', message: 'fixture database failure' } };
      }
      let selected = tableRows.filter(row => filters.every(predicate => predicate(row)));
      if (operation === 'insert' || operation === 'upsert') {
        const incoming = Array.isArray(payload) ? payload : [payload];
        selected = [];
        for (const data of incoming) {
          const existing = table === 'google_review_audit_log' ? null : tableRows.find(row => (table==='google_review_targets'?['connection_id','branch_id','month']:['connection_id', 'location_id', 'review_id', 'kind']).every(column => row[column] === data[column]));
          if (existing && operation === 'insert') return { data: null, error: { code: '23505', message: 'fixture duplicate' } };
          if (existing) Object.assign(existing, clone(data));
          const row = existing || { id: randomUUID(), version: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_error: '', ...clone(data) };
          if (!existing) tableRows.push(row);
          selected.push(row);
        }
      } else if (operation === 'update') {
        for (const row of selected) Object.assign(row, clone(payload));
      }
      if (ordering) selected.sort((a, b) => String(a[ordering.column]).localeCompare(String(b[ordering.column])) * (ordering.ascending ? 1 : -1));
      selected = selected.slice(offset, offset + maximum);
      if (mode === 'single' && selected.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'fixture row count mismatch' } };
      if (mode === 'maybeSingle' && selected.length > 1) return { data: null, error: { code: 'PGRST116', message: 'fixture row count mismatch' } };
      return { data: clone(mode === 'many' ? selected : selected[0] || null), error: null };
    }
    return builder;
  }
  const context = vm.createContext({
    URL, URLSearchParams, Request, Response, TextEncoder, TextDecoder, Uint8Array, btoa, atob, crypto: webcrypto,
    AbortSignal: options.abortPreparation ? { timeout: () => AbortSignal.abort() } : AbortSignal,
    createClient() {
      return {
        auth: { async getUser() { return { data: { user: { id: options.userId || OWNER, app_metadata: {}, user_metadata: { role: 'admin' } } }, error: null }; } },
        from: query,
      };
    },
    async fetch(url, init = {}) {
      const parsed = new URL(url), method = init.method || 'GET';
      calls.push({ url: parsed, method, body: init.body ? String(init.body) : null, headers: init.headers });
      if (init.signal?.aborted) throw init.signal.reason;
      if (parsed.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'fixture-access' });
      if (parsed.hostname === 'fixture.supabase.invalid') {
        assert.equal(parsed.pathname, '/functions/v1/google-review-ai');
        state.aiCount++;
        if (state.beforeAI) await state.beforeAI();
        if (state.aiStatus !== 200) return Response.json({ error: 'Fixture AI unavailable' }, { status: state.aiStatus });
        return Response.json(state.aiDraft || { reply: REPLY, tone: 'samimi', requires_human_review: false, risk_reason: '', suggested_route: 'standard', quality_score: 95 });
      }
      if (parsed.hostname === 'mybusinessbusinessinformation.googleapis.com') return Response.json({ name: `locations/${LOCATION}`, storeCode: options.storeCode || '13674839659006303129', title: 'OTOTR Oto Ekspertiz Bursa Nilüfer' });
      assert.equal(parsed.hostname, 'mybusiness.googleapis.com', 'Unexpected remote API');
      if (method === 'PUT') {
        state.putCount++;
        if (state.beforePut) await state.beforePut();
        const data = JSON.parse(init.body);
        if (state.putFailure === 'before') throw new TypeError('fixture network unavailable');
        if (typeof state.putFailure === 'number') return Response.json({ error: { status: 'PERMISSION_DENIED', message: 'fixture Google rejected' } }, { status: state.putFailure });
        remote.reviewReply = { comment: data.comment, updateTime: new Date().toISOString(), ...(state.putReplyState ? { reviewReplyState: state.putReplyState } : {}), ...(state.putPolicyViolation ? { policyViolation: state.putPolicyViolation } : {}) };
        if (state.putFailure === 'after') throw new TypeError('fixture response lost after remote write');
        return state.putResponse ? state.putResponse(clone(remote.reviewReply)) : Response.json(remote.reviewReply);
      }
      if (state.getFailure) return Response.json({ error: { status: 'UNAVAILABLE', message: 'fixture Google read failed' } }, { status: state.getFailure });
      if (state.directNotFound && !parsed.pathname.endsWith('/reviews')) return Response.json({ error: { status: 'NOT_FOUND', message: 'fixture review id not found' } }, { status: 404 });
      if (parsed.pathname.endsWith('/reviews')) return state.listResponse ? state.listResponse(parsed, clone(remote)) : Response.json({ reviews: [state.readTransform ? state.readTransform(clone(remote)) : remote], totalReviewCount: 1 });
      return Response.json(state.readTransform ? state.readTransform(clone(remote)) : remote);
    },
    Deno: { env: { get(name) { return values[name]; } }, serve(fn) { handler = fn; } },
  });
  vm.runInContext(javascript, context, { filename: 'google-business-oauth-workflow.js' });
  return {
    calls, mutations, rows, state, audit, policies,
    rotateClient(value) { values.GOOGLE_OAUTH_CLIENT_ID = value; },
    setRemoteReply(text, extra = {}) { remote.reviewReply = { comment: text, updateTime: new Date().toISOString(), ...extra }; },
    setRemoteComment(text) { remote.comment = text; },
    setRemoteReplyUrl(value) { if (value === undefined) delete remote.reviewReplyUrl; else remote.reviewReplyUrl = value; },
    getRemoteReply() { return remote.reviewReply?.comment || ''; },
    async request(body) {
      const response = await handler(new Request('https://fixture.supabase.invalid/functions/v1/google-business-oauth', { method: 'POST', headers: { authorization: 'Bearer fixture-session', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
      return { status: response.status, data: await response.json() };
    },
  };
}

const REPLY = 'Deneyiminizi paylaştığınız için teşekkür ederiz.\n\nOTOTR Bursa Nilüfer Otoekspertiz Ekibi';
async function saveDraft(f, extra = {}) {
  const response = await f.request({ action: 'save_draft', ...TARGET, reply_text: REPLY, draft_source: 'manual', ...extra });
  assert.ok(response.status >= 200 && response.status < 300, JSON.stringify(response));
  assert.ok(response.data.item?.id, 'saved draft must be returned');
  return response.data.item;
}
const publishBody = item => ({ action: 'publish_reply', item_id: item.id, expected_version: item.version, approved: true });
const prepareBody = extra => ({ action: 'prepare_draft', ...TARGET, ...extra });

test('automatic preparation persists verified AI draft and analysis without approval or publication', async () => {
  const f = workflowFixture();
  const result = await f.request(prepareBody({ review: { comment: 'Forged client content', reviewerName: 'Forged client name' }, reviewer_name: 'Forged client name', branch_name: 'Wrong branch' }));
  assert.equal(result.status, 200);
  const item = result.data.item;
  assert.equal(item.status, 'approval_pending'); assert.equal(item.draft_source, 'openai');
  assert.equal(item.reply_text, REPLY); assert.equal(item.expected_reply, ''); assert.equal(item.version, 2);
  assert.equal(item.approved_at, null); assert.equal(item.approved_by, null); assert.equal(item.published_at, null);
  assert.equal(item.review_snapshot.ai_analysis.quality_score, 95);
  assert.equal(f.state.putCount, 0); assert.equal(f.state.aiCount, 1);
  const call = f.calls.find(c => c.url.pathname === '/functions/v1/google-review-ai');
  assert.equal(call.headers.Authorization, 'Bearer fixture-session'); assert.equal(call.headers.apikey, 'fixture-public');
  assert.deepEqual(JSON.parse(call.body), { action: 'generate', branch: { id: BRANCH }, review: { id:'review-one', rating: 5, comment: 'Fixture public review', reviewerName: 'Fixture reviewer' } });
  assert.doesNotMatch(JSON.stringify(result.data), /fixture-refresh|fixture-secret|refresh_token_encrypted/);
});

test('concurrent tabs generate only once and a later call preserves the saved draft', async () => {
  const f = workflowFixture();
  let release, entered;
  const waiting = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  f.state.beforeAI = async () => { entered(); await waiting; };
  const first = f.request(prepareBody()); await started;
  const duplicate = await f.request(prepareBody());
  assert.equal(duplicate.status, 200); assert.equal(duplicate.data.preparing, true); assert.equal(f.state.aiCount, 1);
  release(); const complete = await first;
  const calls = f.calls.length;
  const again = await f.request(prepareBody());
  assert.equal(again.data.item.id, complete.data.item.id); assert.equal(again.data.existing, true);
  assert.equal(f.calls.length, calls); assert.equal(f.rows.length, 1); assert.equal(f.state.aiCount, 1);
});

test('an automatically prepared draft still needs explicit approval of its stored version', async () => {
  const f = workflowFixture(); const item = (await f.request(prepareBody())).data.item;
  assert.equal(f.state.putCount, 0);
  assert.equal((await f.request({ ...publishBody(item), approved: false })).status, 400);
  assert.equal((await f.request({ ...publishBody(item), expected_version: item.version - 1 })).status, 409);
  assert.equal(f.state.putCount, 0);
  const approved = await f.request(publishBody(item));
  assert.equal(approved.data.item.status, 'published'); assert.equal(f.state.putCount, 1); assert.equal(f.getRemoteReply(), REPLY);
});

test('simultaneous first reservations use the unique database identity before paid generation', async () => {
  const f = workflowFixture();
  const results = await Promise.all([f.request(prepareBody()), f.request(prepareBody()), f.request(prepareBody())]);
  assert.ok(results.every(result => result.status === 200)); assert.equal(f.rows.length, 1); assert.equal(f.state.aiCount, 1);
  assert.equal(f.rows[0].status, 'approval_pending'); assert.equal(f.state.putCount, 0);
});

test('existing manual draft and published reply are untouched by auto preparation', async () => {
  const f = workflowFixture(); let item = await saveDraft(f);
  const before = clone(item), calls = f.calls.length;
  assert.deepEqual((await f.request(prepareBody())).data.item, before); assert.equal(f.calls.length, calls);
  const published = await f.request(publishBody(item)); item = published.data.item;
  assert.deepEqual((await f.request(prepareBody({ retry: true, item_id: item.id, expected_version: item.version }))).data.item, item);
  assert.equal(f.state.aiCount, 0); assert.equal(f.state.putCount, 1);
});

test('Google existing reply skips AI and persists a non-publishable failed preparation', async () => {
  const f = workflowFixture({ remoteReply: 'Fixture existing Google reply' });
  const result = await f.request(prepareBody());
  assert.equal(result.status, 200); assert.equal(result.data.skipped, true);
  assert.equal(result.data.item.status, 'draft_failed'); assert.equal(result.data.item.reply_text, '');
  assert.equal(f.state.aiCount, 0); assert.equal(f.getRemoteReply(), 'Fixture existing Google reply'); assert.equal(f.state.putCount, 0);
});

test('AI failure never enters an automatic retry loop and explicit retry requires the saved version', async () => {
  const f = workflowFixture(); f.state.aiStatus = 503;
  const first = await f.request(prepareBody()); const failed = first.data.item;
  assert.equal(failed.status, 'draft_failed'); assert.equal(failed.draft_source, 'manual'); assert.equal(first.data.requires_retry, true);
  await f.request(prepareBody()); await f.request(prepareBody()); assert.equal(f.state.aiCount, 1);
  assert.equal((await f.request(prepareBody({ retry: true }))).status, 400);
  assert.equal((await f.request(prepareBody({ retry: true, item_id: failed.id, expected_version: 999 }))).status, 409);
  f.state.aiStatus = 200;
  const retry = await f.request(prepareBody({ retry: true, item_id: failed.id, expected_version: failed.version }));
  assert.equal(retry.data.item.status, 'approval_pending'); assert.equal(f.state.aiCount, 2);
  assert.equal(retry.data.item.version, failed.version + 2); assert.equal(f.state.putCount, 0);
});

test('stale preparation is recovered to failed without a fresh paid call', async () => {
  const f = workflowFixture(); f.state.aiStatus = 503;
  const result = await f.request(prepareBody());
  Object.assign(f.rows[0], { status: 'preparing', attempt_id: randomUUID(), updated_at: '2026-01-01T00:00:00Z' });
  const recovered = await f.request(prepareBody());
  assert.equal(recovered.data.item.status, 'draft_failed'); assert.equal(recovered.data.item.version, result.data.item.version + 1); assert.equal(f.state.aiCount, 1);
});

test('explicit stale retry reclaims atomically and the old worker cannot overwrite its result', async () => {
  const f = workflowFixture(); let release, entered;
  const waiting = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  f.state.beforeAI = async () => { if (f.state.aiCount === 1) { entered(); await waiting; } };
  const old = f.request(prepareBody()); await started;
  f.rows[0].updated_at = '2026-01-01T00:00:00Z'; const stale = clone(f.rows[0]);
  const retry = await f.request(prepareBody({ retry: true, item_id: stale.id, expected_version: stale.version }));
  assert.equal(retry.data.item.status, 'approval_pending');
  release(); assert.equal((await old).status, 409);
  assert.deepEqual(f.rows[0], retry.data.item); assert.equal(f.state.aiCount, 2); assert.equal(f.state.putCount, 0);
});

for (const during of ['reply', 'review', 'reviewer name']) {
  test(`a ${during} changed on Google during AI generation cannot become an approvable stale draft`, async () => {
    const f = workflowFixture();
    f.state.beforeAI = () => {
      if (during === 'reply') f.setRemoteReply('Fixture external reply');
      else if (during === 'review') f.setRemoteComment('Fixture changed review');
      else f.state.readTransform = review => ({ ...review, reviewer: { displayName: 'Changed fixture reviewer' } });
    };
    const result = await f.request(prepareBody());
    assert.equal(result.data.item.status, 'draft_failed'); assert.equal(result.data.item.reply_text, ''); assert.equal(f.state.putCount, 0);
    if (during === 'reply') assert.equal(f.getRemoteReply(), 'Fixture external reply');
  });
}

test('preparing drafts cannot be saved, approved or verified as a public reply', async () => {
  const f = workflowFixture(); f.state.aiStatus = 503;
  await f.request(prepareBody()); Object.assign(f.rows[0], { status: 'preparing', attempt_id: randomUUID() }); const item = clone(f.rows[0]);
  const saved = await f.request({ action: 'save_draft', ...TARGET, item_id: item.id, expected_version: item.version, reply_text: REPLY });
  assert.equal(saved.status, 409); assert.equal((await f.request(publishBody(item))).status, 409);
  assert.equal((await f.request({ ...publishBody(item), action: 'verify_reply' })).status, 409); assert.equal(f.state.putCount, 0);
});

test('failed preparation may be replaced with an explicitly saved manual draft and new approval', async () => {
  const f = workflowFixture(); f.state.aiStatus = 503;
  const failed = (await f.request(prepareBody())).data.item;
  const manual = await saveDraft(f, { item_id: failed.id, expected_version: failed.version });
  assert.equal(manual.status, 'approval_pending'); assert.equal(manual.draft_source, 'manual'); assert.equal(manual.approved_at, null); assert.equal(manual.version, failed.version + 1);
});

test('preparation deadline is persisted as failure instead of success or automatic retries', async () => {
  const f = workflowFixture({ abortPreparation: true });
  const result = await f.request(prepareBody());
  assert.equal(result.status, 200); assert.equal(result.data.item.status, 'draft_failed'); assert.match(result.data.item.last_error, /zaman aşım/);
  assert.equal(f.state.aiCount, 0); assert.equal((await f.request(prepareBody())).data.existing, true);
});

test('wrong branch, invalid review, unauthorized user and database failure spend no AI calls', async () => {
  for (const options of [{ storeCode: '05971556162544786377' }, { reviewId: 'wrong-review' }, { userId: OTHER }]) {
    const f = workflowFixture(options); const result = await f.request(prepareBody());
    assert.ok(result.status >= 400 || result.data.item.status === 'draft_failed'); assert.equal(f.state.aiCount, 0); assert.equal(f.state.putCount, 0);
  }
  const invalid = workflowFixture(); assert.equal((await invalid.request(prepareBody({ branch_id: '__proto__' }))).status, 400); assert.equal(invalid.rows.length, 0);
  const broken = workflowFixture(); broken.state.failAllWrites = true; assert.equal((await broken.request(prepareBody())).status, 503); assert.equal(broken.calls.length, 0);
});

test('AI response with an invalid signature cannot be mislabeled as an OpenAI approval draft', async () => {
  const f = workflowFixture(); f.state.aiDraft = { reply: 'Fixture wrong signature', requires_human_review: false };
  const result = await f.request(prepareBody());
  assert.equal(result.data.item.status, 'approval_pending');
  assert.equal(result.data.item.draft_source, 'openai');
  assert.match(result.data.item.reply_text, /OTOTR Bursa Nilüfer Otoekspertiz Ekibi$/);
});

test('draft is persisted against verified Google IDs and canonical branch, without publishing', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f, { branch_name: 'Forged other branch', draft_source: 'local_template' });
  assert.equal(f.rows.length, 1);
  assert.equal(item.status, 'approval_pending');
  assert.equal(item.kind, 'reply');
  assert.equal(item.branch_id, BRANCH);
  assert.equal(item.account_id, TARGET.account_id);
  assert.equal(item.location_id, TARGET.location_id);
  assert.equal(item.review_id, TARGET.review_id);
  assert.equal(item.reply_text, REPLY);
  assert.equal(item.draft_source, 'local_template');
  assert.notEqual(item.branch_name, 'Forged other branch');
  assert.match(item.branch_name, /Nilüfer/);
  assert.equal(f.state.putCount, 0);
  const beforeListCalls = f.calls.length;
  const listed = await f.request({ action: 'workflow_list' });
  assert.equal(listed.status, 200);
  assert.equal(listed.data.items.length, 1);
  assert.equal(listed.data.items[0].id, item.id);
  assert.equal(f.calls.length, beforeListCalls, 'saved tasks must remain readable without calling Google');
  assert.doesNotMatch(JSON.stringify(listed.data), /fixture-refresh|fixture-secret|refresh_token_encrypted/);
});

test('empty reply is rejected instead of creating an unusable approval item', async () => {
  const f = workflowFixture();
  const response = await f.request({ action: 'save_draft', ...TARGET, reply_text: '   ', draft_source: 'manual' });
  assert.equal(response.status, 400);
  assert.equal(f.rows.length, 0);
});

test('a Google location cannot be mislabeled as a different OTOTR branch', async () => {
  const f = workflowFixture({ storeCode: '03710924650104046695' });
  const response = await f.request({ action: 'save_draft', ...TARGET, reply_text: REPLY, draft_source: 'manual' });
  assert.ok(response.status >= 400);
  assert.equal(f.rows.length, 0);
  assert.equal(f.state.putCount, 0);
});

test('duplicate draft create never creates two rows or overwrites the first text silently', async () => {
  const f = workflowFixture();
  await saveDraft(f);
  const again = await f.request({ action: 'save_draft', ...TARGET, reply_text: 'Second independent draft must not overwrite.', draft_source: 'manual' });
  assert.ok([200, 409].includes(again.status), JSON.stringify(again));
  assert.equal(f.rows.length, 1);
  assert.equal(f.rows[0].reply_text, REPLY);
});

test('the same Google location/review cannot get a second approval row through another account wrapper', async () => {
  const f = workflowFixture();
  await saveDraft(f);
  const response = await f.request({ action: 'save_draft', ...TARGET, account_id: '789', reply_text: 'Conflicting reply from another Google account wrapper.', draft_source: 'manual' });
  assert.equal(response.status, 409);
  assert.equal(f.rows.length, 1);
  assert.equal(f.rows[0].account_id, TARGET.account_id);
  assert.equal(f.rows[0].reply_text, REPLY);
});

test('draft edit uses version checking and does not change the Google target', async () => {
  const f = workflowFixture();
  const initial = await saveDraft(f);
  const edited = await saveDraft(f, { item_id: initial.id, expected_version: initial.version, reply_text: 'Onay öncesinde düzenlenen yeni cevap.' });
  assert.equal(edited.version, initial.version + 1);
  const stale = await f.request({ action: 'save_draft', ...TARGET, item_id: initial.id, expected_version: initial.version, reply_text: 'Stale edit must never win.', draft_source: 'manual' });
  assert.equal(stale.status, 409);
  assert.equal(f.rows[0].reply_text, edited.reply_text);
  assert.equal(f.rows[0].account_id, TARGET.account_id);
  assert.equal(f.rows[0].location_id, TARGET.location_id);
  assert.equal(f.rows[0].review_id, TARGET.review_id);
});

test('publishing requires explicit approval of the current stored version', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  for (const body of [
    { ...publishBody(item), approved: false },
    { ...publishBody(item), approved: undefined },
    { ...publishBody(item), expected_version: item.version + 1 },
  ]) {
    const response = await f.request(body);
    assert.ok(response.status >= 400);
  }
  assert.equal(f.state.putCount, 0);
  assert.equal(f.rows[0].status, 'approval_pending');
});

test('approved publication uses stored IDs/text and verifies the remote reply', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  const response = await f.request({ ...publishBody(item), account_id: '999', location_id: '888', review_id: 'malicious', reply_text: 'Unapproved replacement' });
  assert.equal(response.status, 200, JSON.stringify(response));
  assert.equal(response.data.item.status, 'published');
  assert.equal(f.rows[0].status, 'published');
  assert.equal(f.rows[0].approved_by, OWNER);
  assert.ok(f.rows[0].approved_at);
  assert.ok(f.rows[0].published_at);
  assert.equal(f.getRemoteReply(), REPLY);
  const put = f.calls.find(call => call.method === 'PUT');
  assert.equal(put.url.pathname, `/v4/accounts/123/locations/${LOCATION}/reviews/review-one/reply`);
  assert.deepEqual(JSON.parse(put.body), { comment: REPLY });
  assert.equal(f.audit.length, 1);
  assert.equal(f.audit[0].action, 'publish_reply');
  assert.equal(f.audit[0].actor_id, OWNER);
  assert.equal(f.audit[0].after_state.status, 'published');
  const putIndex = f.calls.indexOf(put);
  assert.ok(f.calls.slice(putIndex + 1).some(call => call.method === 'GET' && call.url.hostname === 'mybusiness.googleapis.com'), 'must verify after the write');
});

test('repeating the same successful approval does not send another Google write', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  assert.equal((await f.request(publishBody(item))).status, 200);
  const again = await f.request(publishBody(item));
  assert.equal(again.status, 200, JSON.stringify(again));
  assert.equal(again.data.item.status, 'published');
  assert.equal(f.state.putCount, 1);
});

test('concurrent approval claims permit at most one remote write', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  f.state.beforePut = async () => { entered(); await gate; };
  const first = f.request(publishBody(item));
  await started;
  try {
    const second = await f.request(publishBody(item));
    assert.equal(second.status, 409);
  } finally { release(); }
  assert.equal((await first).status, 200);
  assert.equal(f.state.putCount, 1);
});

test('another Google reply added after drafting is never silently overwritten', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.setRemoteReply('A branch manager answered directly in Google.');
  const response = await f.request(publishBody(item));
  assert.equal(response.status, 200, JSON.stringify(response));
  assert.equal(response.data.item.review_snapshot.reply_conflict, true);
  assert.equal(f.state.putCount, 0);
  assert.equal(f.rows[0].status, 'publish_failed');
  assert.equal(f.getRemoteReply(), 'A branch manager answered directly in Google.');
});

test('a Google rejection is not represented as a published reply', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 403;
  const response = await f.request(publishBody(item));
  assert.ok(response.status >= 400);
  assert.equal(f.rows[0].status, 'publish_failed');
  assert.ok(f.rows[0].last_error);
  assert.equal(f.getRemoteReply(), '');
});

test('Google server error during PUT remains uncertain rather than unlocking edits', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 503;
  const response = await f.request(publishBody(item));
  assert.equal(response.status, 503);
  assert.equal(f.rows[0].status, 'publish_unknown');
});

test('a direct retry while a Nilüfer send is uncertain is rejected before any Google write', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 'before';
  await f.request(publishBody(item));
  assert.equal(f.rows[0].status, 'publish_unknown');
  const retried = await f.request(publishBody(item));
  assert.equal(retried.status, 409);
  assert.equal(f.rows[0].status, 'publish_unknown');
  assert.equal(f.getRemoteReply(), '');
  assert.equal(f.state.putCount, 1, 'Only the original attempt can write to Google');
});

test('a lost response after successful Google write is recovered read-only', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 'after';
  const response = await f.request(publishBody(item));
  assert.ok(response.status >= 400);
  assert.equal(f.rows[0].status, 'publish_unknown');
  assert.equal(f.getRemoteReply(), REPLY);
  f.state.putFailure = null;
  const checked = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(checked.status, 200, JSON.stringify(checked));
  assert.equal(checked.data.item.status, 'published');
  assert.equal(f.state.putCount, 1);
});

test('failed local finalization cannot pretend success and can recover without a second write', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.failPublishedWrite = true;
  const response = await f.request(publishBody(item));
  assert.ok(response.status >= 400);
  assert.notEqual(f.rows[0].status, 'published');
  assert.equal(f.getRemoteReply(), REPLY);
  f.state.failPublishedWrite = false;
  // If the failed database write left a lock, it must expire before recovery claims it.
  f.rows[0].updated_at = new Date(Date.now() - 120_000).toISOString();
  const checked = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(checked.status, 200, JSON.stringify(checked));
  assert.equal(checked.data.item.status, 'published');
  assert.equal(f.state.putCount, 1);
});

test('unknown publication preserves immutable text until its outcome is resolved', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 'after';
  await f.request(publishBody(item));
  const edited = await f.request({ action: 'save_draft', ...TARGET, item_id: item.id, expected_version: item.version, reply_text: 'Unsafe edit while write outcome is unknown.', draft_source: 'manual' });
  assert.equal(edited.status, 409);
  assert.equal(f.rows[0].reply_text, REPLY);
});

test('even a new approval cannot overwrite a conflicting existing Nilüfer reply', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 'before';
  await f.request(publishBody(item));
  assert.equal(f.rows[0].status, 'publish_unknown');
  f.state.putFailure = null;
  const externalReply = 'A manager has already answered this customer in Google.';
  f.setRemoteReply(externalReply);
  const checked = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(checked.status, 200);
  assert.equal(checked.data.item.status, 'publish_failed');
  assert.equal(checked.data.item.review_snapshot.current_reply, externalReply);
  assert.equal(checked.data.item.review_snapshot.reply_conflict, true);
  assert.equal(f.getRemoteReply(), externalReply);
  assert.equal(f.state.putCount, 1, 'Verification must not write to Google');
  const bypass = await f.request(publishBody(item));
  assert.equal(bypass.status, 409, 'Old approval cannot overwrite the newly observed reply');
  const saved = await saveDraft(f, { item_id: item.id, expected_version: item.version, reply_text: 'Reviewed revised reply.' });
  assert.equal(saved.version, item.version + 1);
  assert.equal(saved.expected_reply, externalReply);
  assert.equal(saved.review_snapshot.reply_conflict, undefined);
  assert.equal((await f.request(publishBody(item))).status, 409, 'Stale version must still fail');
  const published = await f.request(publishBody(saved));
  assert.equal(published.data.item.status, 'publish_failed');
  assert.equal(published.data.item.review_snapshot.current_reply, externalReply);
  assert.equal(published.data.item.review_snapshot.reply_conflict, true);
  assert.equal(f.getRemoteReply(), externalReply);
  assert.equal(f.state.putCount, 1);
});

test('failed Google verification keeps outcome unknown and does not unlock draft edits', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 'before';
  await f.request(publishBody(item));
  f.state.getFailure = 503;
  const checked = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(checked.status, 503);
  assert.equal(f.rows[0].status, 'publish_unknown');
  assert.equal(f.rows[0].review_snapshot.reply_conflict, undefined);
  f.state.getFailure = null;
  const edited = await f.request({ action: 'save_draft', ...TARGET, item_id: item.id, expected_version: item.version, reply_text: 'Do not unlock on a failed read.' });
  assert.equal(edited.status, 409);
  assert.equal(f.rows[0].reply_text, REPLY);
});

test('source observations are scoped, read-only and never enter actionable items', async () => {
  const observation={id:'observation',connection_id:'ototr-primary',branch_id:BRANCH,state:'awaiting_api',observed_at:'2026-12-18T21:00:00Z',comment:'Fixture only'};
  const f=workflowFixture({observations:[observation,{...observation,id:'foreign',branch_id:'branch-google-gebze'},{...observation,id:'linked',state:'api_linked'}]});
  const listed=await f.request({action:'workflow_list'});
  assert.equal(listed.status,200,JSON.stringify(listed));
  assert.deepEqual(listed.data.source_observations.map(row=>row.id),['observation']);
  assert.equal(listed.data.items.length,0); assert.equal(f.state.putCount,0); assert.equal(f.state.aiCount,0);
  assert.equal(f.rows.length,0);
});

test('saved branch task is shared, uniquely identified, and can be completed with a version', async () => {
  const f = workflowFixture();
  const created = await f.request({ action: 'create_task', ...TARGET, kind: 'branch' });
  assert.equal(created.status, 200, JSON.stringify(created));
  const item = created.data.item;
  assert.equal(item.kind, 'branch');
  assert.equal(item.status, 'open');
  const again = await f.request({ action: 'create_task', ...TARGET, kind: 'branch' });
  assert.ok([200, 409].includes(again.status));
  assert.equal(f.rows.length, 1);
  const completed = await f.request({ action: 'update_task', item_id: item.id, expected_version: item.version, status: 'done', note: 'Şube yönetimi değerlendirdi.' });
  assert.equal(completed.status, 200, JSON.stringify(completed));
  assert.equal(completed.data.item.status, 'done');
  assert.equal(f.state.putCount, 0);
  const listed = await f.request({ action: 'workflow_list' });
  assert.equal(listed.data.items[0].status, 'done');
});

test('OAuth client rotation preserves shared tasks but blocks all Google token use until reconnect', async () => {
  const f = workflowFixture();
  const created = await f.request({ action: 'create_task', ...TARGET, kind: 'branch' });
  const item = created.data.item;
  f.rotateClient('new-approved-project-client');
  const callCount = f.calls.length;
  const status = await f.request({ action: 'status' });
  assert.equal(status.data.connected, false);
  assert.equal(status.data.reconnection_required, true);
  const listed = await f.request({ action: 'workflow_list' });
  assert.equal(listed.status, 200);
  assert.equal(listed.data.items[0].id, item.id);
  const completed = await f.request({ action: 'update_task', item_id: item.id, expected_version: item.version, status: 'done', note: 'Handled while reconnect is pending.' });
  assert.equal(completed.data.item.status, 'done');
  const draft = await f.request({ action: 'save_draft', ...TARGET, reply_text: REPLY });
  assert.equal(draft.status, 409);
  assert.equal(f.calls.length, callCount, 'Client rotation must never try old credentials against Google');
});

test('task updates cannot mark a reply as published or bypass approval', async () => {
  const f = workflowFixture();
  const draft = await saveDraft(f);
  const response = await f.request({ action: 'update_task', item_id: draft.id, expected_version: draft.version, status: 'done' });
  assert.ok(response.status >= 400);
  assert.equal(f.rows[0].status, 'approval_pending');
  assert.equal(f.state.putCount, 0);
});

test('database read and save failures remain explicit errors', async () => {
  const f = workflowFixture();
  f.state.failReads = true;
  const listed = await f.request({ action: 'workflow_list' });
  assert.equal(listed.status, 503);
  assert.equal(listed.data.items, undefined);
  f.state.failReads = false;
  f.state.failAllWrites = true;
  const saved = await f.request({ action: 'save_draft', ...TARGET, reply_text: REPLY, draft_source: 'manual' });
  assert.equal(saved.status, 503);
  assert.equal(f.rows.length, 0);
  assert.equal(f.state.putCount, 0);
});

test('a stale publish lock requires verification before any retry', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.rows[0].status = 'publishing';
  f.rows[0].attempt_id = randomUUID();
  f.rows[0].updated_at = new Date(Date.now() - 120_000).toISOString();
  const blocked = await f.request(publishBody(item));
  assert.equal(blocked.status, 409);
  assert.equal(f.state.putCount, 0);
  const checked = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(checked.status, 200);
  assert.equal(checked.data.item.status, 'publish_unknown');
  assert.equal(f.state.putCount, 0);
});

test('verification of an unknown outcome never itself publishes the draft', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.state.putFailure = 'before';
  await f.request(publishBody(item));
  assert.equal(f.rows[0].status, 'publish_unknown');
  f.state.putFailure = null;
  const checked = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(checked.status, 200);
  assert.equal(checked.data.item.status, 'publish_unknown');
  assert.equal(f.state.putCount, 1);
  assert.equal(f.getRemoteReply(), '');
  const retry = await f.request(publishBody(item));
  assert.equal(retry.status, 409);
  assert.equal(f.state.putCount, 1);
  assert.equal(f.getRemoteReply(), '');
});

const GOOGLE_TRANSLATION = '\n\n(Translated by Google)\nThank you for sharing your experience. OTOTR Bursa Nilufer Branch Team';
test('fresh Google GET confirms the exact approved original followed by Google translation markup', async () => {
  const f = workflowFixture(); const item = await saveDraft(f);
  f.state.putReplyState = 'APPROVED';
  f.state.readTransform = review => { if (review.reviewReply) review.reviewReply.comment += GOOGLE_TRANSLATION; return review; };
  const response = await f.request(publishBody(item));
  assert.equal(response.status, 200); assert.equal(response.data.item.status, 'published');
  assert.equal(response.data.item.reply_text, REPLY); assert.equal(f.state.putCount, 1);
  assert.equal(response.data.item.review_snapshot.google_reply_state, 'APPROVED');
});

test('an approved false conflict is reconciled read-only and clears obsolete conflict metadata', async () => {
  const f = workflowFixture(); const item = await saveDraft(f);
  f.state.putFailure = 'before'; await f.request(publishBody(item)); f.state.putFailure = null;
  f.setRemoteReply(REPLY + GOOGLE_TRANSLATION, { reviewReplyState: 'APPROVED' });
  Object.assign(f.rows[0], { status: 'publish_failed', review_snapshot: { ...f.rows[0].review_snapshot, reply_conflict: true, current_reply: REPLY + GOOGLE_TRANSLATION } });
  const writes = f.state.putCount;
  const result = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(result.status, 200); assert.equal(result.data.item.status, 'published'); assert.equal(f.state.putCount, writes);
  assert.equal(result.data.item.review_snapshot.reply_conflict, undefined); assert.equal(result.data.item.review_snapshot.current_reply, undefined); assert.equal(result.data.item.last_error, null);
});

for (const actual of [REPLY + ' Extra text', REPLY + '\n\n(Translated by Google)\n ', REPLY.replace('Deneyiminizi', 'deneyiminizi') + GOOGLE_TRANSLATION, REPLY + GOOGLE_TRANSLATION + GOOGLE_TRANSLATION, 'Changed original' + GOOGLE_TRANSLATION]) {
  test('translation handling does not accept changed original, arbitrary suffix, empty or duplicate markers', async () => {
    const f = workflowFixture(); const item = await saveDraft(f);
    f.state.putFailure = 'before'; await f.request(publishBody(item)); f.state.putFailure = null; f.setRemoteReply(actual);
    const count = f.state.putCount;
    const result = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
    assert.equal(result.data.item.status, 'publish_failed'); assert.equal(result.data.item.review_snapshot.reply_conflict, true); assert.equal(f.state.putCount, count); assert.equal(f.getRemoteReply(), actual);
  });
}

test('approved text containing the Google marker is never specially stripped', async () => {
  const f = workflowFixture(); const literal = REPLY + '\n\n(Translated by Google)\nLiteral user-approved content';
  const item = await saveDraft(f, { reply_text: literal });
  f.state.putFailure = 'before'; await f.request(publishBody(item)); f.state.putFailure = null; f.setRemoteReply(literal + GOOGLE_TRANSLATION);
  const result = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(result.data.item.status, 'publish_failed'); assert.equal(result.data.item.review_snapshot.reply_conflict, true);
});

test('Google pending moderation is never published and repeat approval cannot submit another PUT', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.state.putReplyState = 'PENDING';
  const pending = await f.request(publishBody(item));
  assert.equal(pending.status, 200); assert.equal(pending.data.item.status, 'publish_unknown'); assert.equal(pending.data.item.published_at, null);
  assert.equal(pending.data.item.review_snapshot.google_reply_state, 'PENDING');
  assert.equal(pending.data.item.last_error, 'Yanıt gönderildi, kontrol ediliyor. Google’ın yayın kontrolü bekleniyor.');
  await f.request(publishBody(item)); assert.equal(f.state.putCount, 1);
  f.setRemoteReply(REPLY + GOOGLE_TRANSLATION, { reviewReplyState: 'APPROVED' });
  const verified = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
  assert.equal(verified.data.item.status, 'published'); assert.equal(f.state.putCount, 1);
});

test('Google rejected moderation remains failed and exposes its reason without a false success', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.state.putReplyState = 'REJECTED'; f.state.putPolicyViolation = 'REPETITIVE';
  const result = await f.request(publishBody(item));
  assert.equal(result.status, 200); assert.equal(result.data.item.status, 'publish_failed'); assert.equal(result.data.item.published_at, null); assert.match(result.data.item.last_error, /REPETITIVE/);
  await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version }); assert.equal(f.state.putCount, 1);
});

for (const replyState of ['PENDING', 'APPROVED']) {
  test('a PUT receipt with a stale empty GET stays unconfirmed and suppresses a second write', async () => {
    const f = workflowFixture(); const item = await saveDraft(f); f.state.putReplyState = replyState;
    f.state.readTransform = review => { if (f.state.putCount) delete review.reviewReply; return review; };
    const result = await f.request(publishBody(item));
    assert.equal(result.status, 200); assert.equal(result.data.item.status, 'publish_unknown'); assert.equal(result.data.item.published_at, null);
    assert.equal(result.data.item.review_snapshot.google_reply_accepted, true);
    await f.request(publishBody(item)); assert.equal(f.state.putCount, 1);
    f.state.readTransform = null; f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
    const verified = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
    assert.equal(verified.data.item.status, 'published'); assert.equal(f.state.putCount, 1);
  });
}

test('a GET missing moderation state cannot erase an explicit PENDING receipt', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.state.putReplyState = 'PENDING';
  f.state.readTransform = review => { if (review.reviewReply) delete review.reviewReply.reviewReplyState; return review; };
  const result = await f.request(publishBody(item)); assert.equal(result.data.item.status, 'publish_unknown'); assert.equal(result.data.item.review_snapshot.google_reply_state, 'PENDING');
});

test('unknown Google moderation states do not become published merely because the comment matches', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.state.putReplyState = 'FUTURE_REVIEW_STATE';
  const result = await f.request(publishBody(item)); assert.equal(result.data.item.status, 'publish_unknown'); assert.equal(result.data.item.published_at, null);
});

test('unapproved failed or unknown records cannot be promoted by read-only verification', async () => {
  for (const status of ['publish_failed', 'publish_unknown']) {
    const f = workflowFixture(); const item = await saveDraft(f); f.rows[0].status = status; f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
    const result = await f.request({ action: 'verify_reply', item_id: item.id, expected_version: item.version });
    assert.equal(result.status, 409); assert.notEqual(f.rows[0].status, 'published'); assert.equal(f.state.putCount, 0); assert.equal(f.rows[0].approved_at, null);
  }
});

test('a malformed preflight Google review cannot be treated as an empty reply before a write', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.state.readTransform = () => ({});
  const result = await f.request(publishBody(item)); assert.equal(result.status, 502); assert.equal(f.state.putCount, 0); assert.notEqual(f.rows[0].status, 'published');
});

async function approvedVerification(f, status = 'publish_unknown') {
  const item = await saveDraft(f);
  Object.assign(f.rows[0], { status, approved_by: OWNER, approved_at: new Date().toISOString() });
  return { action: 'verify_reply', item_id: item.id, expected_version: item.version };
}
const withoutReply = review => { delete review.reviewReply; return review; };
test('empty individual GET is reconciled from the exact review on a later list page without PUT', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f, 'publish_failed');
  f.rows[0].review_snapshot.reply_conflict = true;
  f.setRemoteReply(REPLY + GOOGLE_TRANSLATION, { reviewReplyState: 'APPROVED' }); f.state.readTransform = withoutReply;
  f.state.listResponse = (url, remote) => Response.json(url.searchParams.has('pageToken') ? { reviews: [remote] } : { reviews: [{ ...remote, reviewId: 'other', name: `accounts/123/locations/${LOCATION}/reviews/other` }], nextPageToken: 'opaque+/= &token' });
  const result = await f.request(verify);
  assert.equal(result.status, 200); assert.equal(result.data.item.status, 'published'); assert.equal(result.data.item.review_snapshot.reply_conflict, undefined); assert.equal(f.state.putCount, 0);
  assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.list');
  assert.equal(result.data.item.review_snapshot.verification_diagnostics.get.reviewReply_present, false);
  assert.equal(result.data.item.review_snapshot.verification_diagnostics.list.reviewReply_comment_length, (REPLY + GOOGLE_TRANSLATION).length);
  assert.equal(f.calls.filter(call => call.url.pathname.endsWith('/reviews')).length, 2);
  assert.equal(f.calls.at(-1).url.searchParams.get('pageToken'), 'opaque+/= &token');
});

test('empty preflight GET cannot overwrite a different reply found in the fresh list', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.setRemoteReply('Fixture different manager reply');
  f.state.readTransform = withoutReply; f.state.listResponse = (_, remote) => Response.json({ reviews: [remote] });
  const result = await f.request(publishBody(item));
  assert.equal(result.status, 200); assert.equal(result.data.item.review_snapshot.reply_conflict, true);
  assert.equal(f.state.putCount, 0); assert.equal(f.getRemoteReply(), 'Fixture different manager reply');
});

test('a coherent existing different reply is preserved and closes the case without PUT', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f, 'publish_failed');
  f.setRemoteReply('Fixture public review deneyiminiz için teşekkür ederiz.', { reviewReplyState: 'APPROVED' });
  const result = await f.request(verify);
  assert.equal(result.status, 200);
  assert.equal(result.data.item.status, 'reply_preserved');
  assert.equal(result.data.item.review_snapshot.existing_reply_accepted, true);
  assert.equal(f.state.putCount, 0);
  assert.equal(f.getRemoteReply(), 'Fixture public review deneyiminiz için teşekkür ederiz.');
});

test('404 verification preserves acceptable list reply and satisfies terminal database constraint', async () => {
  const f=workflowFixture(); const verify=await approvedVerification(f,'publish_failed');
  f.setRemoteReply('Fixture public review deneyiminiz için teşekkür ederiz.',{reviewReplyState:'APPROVED'});
  f.state.directNotFound=true;
  const result=await f.request(verify);
  assert.equal(result.status,200);
  assert.equal(result.data.item.status,'reply_preserved');
  assert.equal(result.data.item.attempt_id,null);
  assert.equal(result.data.item.published_at,null);
  assert.equal(f.state.putCount,0);
});

test('positive individual GET does not require a list lookup and records its source', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
  f.state.listResponse = () => { throw new Error('No list lookup expected'); };
  const result = await f.request(verify); assert.equal(result.data.item.status, 'published'); assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.get'); assert.equal(f.state.putCount, 0);
});

test('previously pending replies missing GET moderation consult the list and require explicit approval there', async () => {
  for (const listState of ['APPROVED', 'PENDING', undefined]) {
    const f = workflowFixture(); const verify = await approvedVerification(f); f.rows[0].review_snapshot.google_reply_state = 'PENDING';
    f.setRemoteReply(REPLY); f.state.listResponse = (_, remote) => Response.json({ reviews: [{ ...remote, reviewReply: { comment: REPLY, ...(listState ? { reviewReplyState: listState } : {}) } }] });
    const result = await f.request(verify), snapshot = result.data.item.review_snapshot;
    assert.equal(result.data.item.status, listState === 'APPROVED' ? 'published' : 'publish_unknown'); assert.equal(snapshot.google_reply_state, listState || 'PENDING');
    assert.equal(snapshot.verification_source, 'reviews.list'); assert.equal(f.state.putCount, 0);
  }
});

test('moderation fallback rejects differing GET/list reply text while preserving Google translation equivalence', async () => {
  for (const [direct, listed, matching] of [
    ['Different external answer', REPLY, false],
    [REPLY, 'Different external answer', false],
    [REPLY + GOOGLE_TRANSLATION, REPLY, true],
    [REPLY, REPLY + GOOGLE_TRANSLATION, true],
  ]) {
    const f = workflowFixture(); const verify = await approvedVerification(f);
    Object.assign(f.rows[0].review_snapshot, { google_reply_state: 'PENDING', google_reply_accepted: true }); f.setRemoteReply(direct);
    f.state.listResponse = (_, remote) => Response.json({ reviews: [{ ...remote, reviewReply: { comment: listed, reviewReplyState: 'APPROVED' } }] });
    const result = await f.request(verify);
    assert.equal(result.status, matching ? 200 : 409); assert.equal(f.rows[0].status, matching ? 'published' : 'publish_unknown'); assert.equal(f.state.putCount, 0);
    if (!matching) { assert.equal(result.data.code, 'GOOGLE_REPLY_CONTENT_CONFLICT'); assert.equal(f.rows[0].review_snapshot.google_reply_state, 'PENDING'); assert.equal(f.rows[0].published_at, null); }
  }
});

test('explicit pending or rejected GET moderation is not replaced by a list approval', async () => {
  for (const state of ['PENDING', 'REJECTED']) {
    const f = workflowFixture(); const verify = await approvedVerification(f); f.rows[0].review_snapshot.google_reply_state = 'PENDING'; f.setRemoteReply(REPLY, { reviewReplyState: state });
    f.state.listResponse = () => { throw new Error('Explicit GET moderation must not fall through to the list'); };
    const result = await f.request(verify);
    assert.equal(result.data.item.status, state === 'PENDING' ? 'publish_unknown' : 'publish_failed'); assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.get'); assert.equal(f.state.putCount, 0);
  }
});

for (const scenario of ['missing', 'wrong-name', 'duplicate', 'malformed', 'cycle', 'second-page-error']) {
  test(`list fallback ${scenario} cannot confirm or permit a write`, async () => {
    const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' }); f.state.readTransform = withoutReply;
    f.state.listResponse = (url, remote) => {
      if (scenario === 'missing') return Response.json({ reviews: [{ ...remote, reviewId: 'different-id', name: `accounts/123/locations/${LOCATION}/reviews/different-id` }] });
      if (scenario === 'wrong-name') return Response.json({ reviews: [{ ...remote, name: `accounts/999/locations/${LOCATION}/reviews/review-one` }] });
      if (scenario === 'duplicate') return Response.json({ reviews: [remote, remote] });
      if (scenario === 'malformed') return Response.json({ reviews: {} });
      if (scenario === 'cycle') return Response.json({ reviews: [], nextPageToken: 'cycle' });
      return url.searchParams.has('pageToken') ? Response.json({ error: { message: 'Fixture listing denied', status: 'PERMISSION_DENIED' } }, { status: 403 }) : Response.json({ reviews: [remote], nextPageToken: 'next' });
    };
    const result = await f.request(verify);
    assert.ok(result.status >= 400); assert.notEqual(f.rows[0].status, 'published'); assert.equal(f.state.putCount, 0);
    if (scenario === 'second-page-error') assert.equal(result.status, 403);
  });
}

test('a 404 individual review lookup falls back to the exact live list without PUT', async () => {
  const f = workflowFixture({ remoteReply: 'Fixture existing Google reply' });
  const draft = await saveDraft(f);
  f.state.directNotFound = true;
  const result = await f.request(publishBody(draft));
  assert.equal(result.status, 200);
  assert.equal(result.data.item.status, 'publish_failed');
  assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.list');
  assert.equal(result.data.item.review_snapshot.verification_diagnostics.direct_get, '404');
  assert.equal(f.state.putCount, 0);
  assert.equal(f.getRemoteReply(), 'Fixture existing Google reply');
});

for (const state of ['PENDING', 'REJECTED']) {
  test(`list reply with ${state} moderation cannot be mislabeled as published`, async () => {
    const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReply(REPLY, { reviewReplyState: state }); f.state.readTransform = withoutReply;
    f.state.listResponse = (_, remote) => Response.json({ reviews: [remote] });
    const result = await f.request(verify); assert.equal(result.data.item.status, state === 'PENDING' ? 'publish_unknown' : 'publish_failed'); assert.equal(f.state.putCount, 0); assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.list');
  });
}

test('conflicting explicit moderation in GET and list fails closed', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
  f.state.readTransform = review => ({ ...review, reviewReply: { comment: '', reviewReplyState: 'PENDING' } });
  f.state.listResponse = (_, remote) => Response.json({ reviews: [remote] });
  const result = await f.request(verify); assert.equal(result.status, 409); assert.equal(result.data.code, 'GOOGLE_REPLY_STATE_CONFLICT'); assert.notEqual(f.rows[0].status, 'published'); assert.equal(f.state.putCount, 0);
});

test('unproven reply alias is diagnostic only and cannot falsely confirm publication', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
  const alias = review => { review.reply = review.reviewReply; delete review.reviewReply; return review; };
  f.state.readTransform = alias; f.state.listResponse = (_, remote) => Response.json({ reviews: [alias(remote)] });
  const result = await f.request(verify); assert.equal(result.data.item.status, 'publish_unknown'); assert.equal(f.state.putCount, 0);
  const diagnostic = result.data.item.review_snapshot.verification_diagnostics;
  assert.equal(diagnostic.get.reviewReply_present, false); assert.equal(diagnostic.get.reply_present, true); assert.equal(diagnostic.list.reply_comment_length, REPLY.length);
  assert.doesNotMatch(JSON.stringify(diagnostic), /Deneyiminizi|teşekkür/);
});

test('matching empty PENDING state in GET and list cannot permit a new PUT', async () => {
  const f = workflowFixture(); const item = await saveDraft(f);
  f.setRemoteReply('', { reviewReplyState: 'PENDING' });
  const result = await f.request(publishBody(item));
  assert.equal(result.status, 409); assert.equal(result.data.code, 'GOOGLE_REPLY_STATE_UNCONFIRMED'); assert.equal(f.state.putCount, 0); assert.notEqual(f.rows[0].status, 'published');
});

const REVIEW_LINK = 'https://search.google.com/local/reviews?placeid=ChIJ-fixture&review_id=fixture&authuser=1&hl=tr';
test('verified Google review links are saved and survive a later read omitting the URL', async () => {
  const f = workflowFixture({ reviewReplyUrl: REVIEW_LINK }); const item = await saveDraft(f);
  assert.equal(item.review_snapshot.review_reply_url, REVIEW_LINK);
  f.setRemoteReplyUrl(undefined);
  const edited = await saveDraft(f, { item_id: item.id, expected_version: item.version, reply_text: `${REPLY}.` });
  assert.equal(edited.review_snapshot.review_reply_url, REVIEW_LINK);
  assert.equal(edited.status, 'approval_pending'); assert.equal(edited.approved_at, null);
});

test('allowed Google link hosts and paths preserve compatible parameters', async () => {
  for (const url of [REVIEW_LINK, 'https://www.google.com/maps/place/Fixture?authuser=1', 'https://google.com/maps?cid=123', 'https://www.google.com/search?q=OTOTR&authuser=1', 'https://maps.google.com/?cid=123', 'https://maps.google.com/maps?cid=123']) {
    const f = workflowFixture({ reviewReplyUrl: url }); const item = await saveDraft(f); assert.equal(item.review_snapshot.review_reply_url, url);
  }
});

test('observed Google Business review link paths are trusted without allowing redirects or host confusion', async () => {
  const path = '/n/fixture_location-1/reviews/fixture_review-1';
  for (const [url, accepted] of [
    [`https://business.google.com${path}`, true],
    ['https://business.google.com/l/fixtureLocation/reviews/fixtureReview_2/?authuser=1', true],
    [`https://business.google.com.evil.test${path}`, false],
    [`https://fixture-user:fixture-password@business.google.com${path}`, false],
    [`https://business.google.com:8443${path}`, false],
    [`http://business.google.com${path}`, false],
    [`https://business.google.com${path}/redirect`, false],
    ['https://business.google.com/n/redirect/reviews/fixtureReview', false],
    ['https://business.google.com/n/fixtureLocation/reviews/%75rl', false],
    [`https://business.google.com${path}?redirect_uri=https://evil.test`, false],
    ['https://business.google.com/n/fixtureLocation/not-reviews/fixtureReview', false],
  ]) {
    const f = workflowFixture({ reviewReplyUrl: url }); const item = await saveDraft(f);
    assert.equal(item.review_snapshot.review_reply_url, accepted ? url : undefined, url); assert.equal(f.state.putCount, 0);
  }
});

test('unsafe or unrecognized review URLs are omitted without changing draft behavior', async () => {
  for (const url of [undefined, 'http://search.google.com/local/reviews', '//search.google.com/local/reviews', 'javascript:alert(1)', 'https://google.com.evil.test/maps', 'https://user:pass@www.google.com/maps', 'https://www.google.com:8443/maps', 'https://www.google.com/url?q=https://evil.test', 'https://www.google.com/maps/redirect', 'https://www.google.com/maps/%75rl', 'https://search.google.com/local/reviews?continue=https://evil.test', 'https://google.com/maps?redirect_uri=https://evil.test', 'https://google.com/maps?target=https://evil.test', 'https://google.com/maps?qurl=https://evil.test', 'https://www.google.com/\nmaps', 'https://www.google.com\\maps', { url: REVIEW_LINK }]) {
    const f = workflowFixture({ reviewReplyUrl: url }); const item = await saveDraft(f);
    assert.equal(item.review_snapshot.review_reply_url, undefined); assert.equal(item.status, 'approval_pending');
  }
});

test('automatic draft preparation persists the safe review URL across an explicit retry', async () => {
  const f = workflowFixture({ reviewReplyUrl: REVIEW_LINK }); f.state.aiStatus = 503;
  const failed = (await f.request(prepareBody())).data.item; assert.equal(failed.review_snapshot.review_reply_url, REVIEW_LINK);
  f.setRemoteReplyUrl(undefined); f.state.aiStatus = 200;
  const ready = (await f.request(prepareBody({ retry: true, item_id: failed.id, expected_version: failed.version }))).data.item;
  assert.equal(ready.status, 'approval_pending'); assert.equal(ready.review_snapshot.review_reply_url, REVIEW_LINK); assert.equal(f.state.putCount, 0);
});

test('read-only pending verification discovers a safe link and retains it after approval', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReplyUrl(REVIEW_LINK); f.setRemoteReply(REPLY, { reviewReplyState: 'PENDING' });
  const pending = await f.request(verify); assert.equal(pending.data.item.review_snapshot.review_reply_url, REVIEW_LINK); assert.equal(pending.data.item.status, 'publish_unknown');
  f.setRemoteReplyUrl(undefined); f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
  const approved = await f.request(verify); assert.equal(approved.data.item.review_snapshot.review_reply_url, REVIEW_LINK); assert.equal(approved.data.item.status, 'published'); assert.equal(f.state.putCount, 0);
});

test('a safe review link can also be discovered through the exact list fallback', async () => {
  const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReplyUrl(REVIEW_LINK); f.setRemoteReply(REPLY, { reviewReplyState: 'APPROVED' });
  f.state.readTransform = review => { delete review.reviewReply; delete review.reviewReplyUrl; return review; };
  f.state.listResponse = (_, remote) => Response.json({ reviews: [remote] });
  const result = await f.request(verify); assert.equal(result.data.item.review_snapshot.review_reply_url, REVIEW_LINK); assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.list'); assert.equal(f.state.putCount, 0);
});

test('review link diagnostics distinguish absent, wrong-type and rejected URLs without retaining values', async () => {
  for (const value of [undefined, { secret: 'fixture-hidden-object' }, 'https://fixture-user:fixture-password@search.google.com/local/reviews/fixture-customer-name?review_id=fixture-review-secret&token=fixture-token-secret', REVIEW_LINK]) {
    const f = workflowFixture(); const verify = await approvedVerification(f); f.setRemoteReplyUrl(value); f.setRemoteReply(REPLY, { reviewReplyState: 'PENDING' });
    const result = await f.request(verify), diagnostic = result.data.item.review_snapshot.verification_diagnostics.get;
    assert.equal(diagnostic.reviewReplyUrl_present, value !== undefined); assert.equal(diagnostic.reviewReplyUrl_type, typeof value); assert.equal(diagnostic.reviewReplyUrl_accepted, value === REVIEW_LINK);
    if (typeof value === 'string') {
      assert.equal(diagnostic.reviewReplyUrl_hostname, 'search.google.com'); assert.equal(diagnostic.reviewReplyUrl_path, value === REVIEW_LINK ? '/local/reviews' : '/local/reviews/:segment');
      assert.deepEqual(diagnostic.reviewReplyUrl_query_parameter_names, value === REVIEW_LINK ? ['placeid', 'review_id', 'authuser', 'hl'] : ['review_id', 'token']);
    }
    assert.doesNotMatch(JSON.stringify(diagnostic), /fixture-|ChIJ|Deneyiminizi|teşekkür/); assert.equal(f.state.putCount, 0); assert.equal(result.data.item.status, 'publish_unknown');
  }
});

test('an uncertain send without an acknowledgement uses a neutral outcome message', async () => {
  const f = workflowFixture(); const item = await saveDraft(f); f.state.putFailure = 'before'; await f.request(publishBody(item));
  assert.equal(f.rows[0].status, 'publish_unknown'); assert.equal(f.rows[0].last_error, 'Gönderim sonucu kontrol ediliyor.');
});

test('saved Google review IDs stay a single encoded path component on publication', async () => {
  const reviewId = 'review/one?two=ü';
  const f = workflowFixture({ reviewId });
  const item = await saveDraft(f, { review_id: reviewId });
  assert.equal((await f.request(publishBody(item))).status, 200);
  const put = f.calls.find(call => call.method === 'PUT');
  assert.equal(put.url.pathname, `/v4/accounts/123/locations/${LOCATION}/reviews/${encodeURIComponent(reviewId)}/reply`);
  assert.equal(put.url.search, '');
});

test('stale task completion cannot overwrite a newer task decision', async () => {
  const f = workflowFixture();
  const created = await f.request({ action: 'create_task', ...TARGET, kind: 'branch' });
  const item = created.data.item;
  const callsBeforeUpdate = f.calls.length;
  const done = await f.request({ action: 'update_task', item_id: item.id, expected_version: item.version, status: 'done', note: 'Current decision' });
  assert.equal(done.status, 200);
  const stale = await f.request({ action: 'update_task', item_id: item.id, expected_version: item.version, status: 'open', note: 'Stale decision' });
  assert.equal(stale.status, 409);
  assert.equal(f.rows[0].status, 'done');
  assert.equal(f.rows[0].note, 'Current decision');
  assert.equal(f.calls.length, callsBeforeUpdate);
});

for (const action of ['workflow_list', 'save_draft', 'create_task', 'update_task', 'publish_reply', 'verify_reply']) {
  test(`unprivileged authenticated user cannot use workflow action ${action}`, async () => {
    const f = workflowFixture({ userId: OTHER });
    const response = await f.request({ action, ...TARGET, kind: 'branch', reply_text: REPLY, approved: true, item_id: randomUUID(), expected_version: 1, status: 'done' });
    assert.equal(response.status, 403);
    assert.equal(f.calls.length, 0);
    assert.equal(f.mutations.length, 0);
  });
}

test('pinned location with an edited store code prepares a draft without publishing',async()=>{
 const f=workflowFixture({storeCode:'edited-code'});const result=await f.request(prepareBody());
 assert.equal(result.status,200);assert.equal(result.data.item.status,'approval_pending');assert.equal(f.state.putCount,0);
});

test('HQ targets save, reload and reject stale concurrent changes without Google calls',async()=>{
 const f=workflowFixture();const input={action:'target_save',branch_id:'branch-google-nilufer',month:'2026-10-01',target:40,expected_version:0};
 const first=await f.request(input);assert.equal(first.status,200);assert.equal(first.data.item.version,1);
 const listed=await f.request({action:'targets_list'});assert.equal(listed.data.items[0].target,40);
 assert.equal((await f.request(input)).status,409);
 const second=await f.request({...input,target:50,expected_version:1});assert.equal(second.data.item.version,2);
 assert.equal((await f.request({...input,target:60,expected_version:1})).status,409);
 assert.equal(f.calls.length,0);
});
test('star target persists alongside the count and survives a count-only update', async () => {
 const f=workflowFixture();
 const input={action:'target_save',branch_id:'branch-google-nilufer',month:'2026-10-01',target:205,expected_version:0};
 const saved=await f.request({...input,rating_target:4.7});
 assert.equal(saved.status,200);
 assert.equal(saved.data.item.rating_target,4.7);
 assert.equal((await f.request({...input,expected_version:1,target:220})).status,200);
 const listed=await f.request({action:'targets_list'});
 assert.equal(listed.data.items[0].rating_target,4.7);
 assert.equal((await f.request({...input,expected_version:2,rating_target:4.77})).status,400);
 assert.equal((await f.request({...input,expected_version:2,rating_target:5.1})).status,400);
});
test('targets reject unauthorized access, inactive branch and invalid input',async()=>{
 const input={action:'target_save',branch_id:'branch-google-nilufer',month:'2026-10-01',target:40,expected_version:0};
 for(const override of [{branch_id:'branch-google-inegol'},{month:'2026-13-01'},{month:'2026-10-02'},{target:0},{target:1.5},{target:10001},{expected_version:-1}]){
  const f=workflowFixture();assert.equal((await f.request({...input,...override})).status,400);assert.equal(f.mutations.length,0);
 }
 const denied=workflowFixture({userId:OTHER});assert.equal((await denied.request(input)).status,403);assert.equal((await denied.request({action:'targets_list'})).status,403);
});

test('a revised rejected draft clears rejection but preserves the legal publication hold', async () => {
  const f = workflowFixture();
  const item = await saveDraft(f);
  f.rows[0].review_snapshot.legal_hold = true;
  const rejected = await f.request({ action: 'reject_draft', branch_id: BRANCH, item_id: item.id, expected_version: item.version, reason: 'Yanıtı düzeltin' });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.item.reply_text, REPLY);
  const edited = await saveDraft(f, { item_id: item.id, expected_version: rejected.data.item.version, reply_text: `Düzenlendi. ${REPLY}` });
  assert.equal(edited.review_snapshot.rejection, undefined);
  assert.equal(edited.review_snapshot.legal_hold, true);
  assert.equal(edited.status, 'approval_pending');
  const blocked = await f.request(publishBody(edited));
  assert.equal(blocked.status, 409);
  assert.match(blocked.data.error, /Hukuki kilit/);
  assert.equal(f.state.putCount, 0);
});

test('preparation retry retains a legal hold through both AI failure and success', async () => {
  const f = workflowFixture();
  f.state.aiStatus = 503;
  const failed = await f.request(prepareBody());
  f.rows[0].review_snapshot.legal_hold = true;
  const retry = await f.request(prepareBody({ item_id: failed.data.item.id, expected_version: failed.data.item.version, retry: true }));
  assert.equal(retry.data.item.status, 'draft_failed');
  assert.equal(retry.data.item.review_snapshot.legal_hold, true);
  f.state.aiStatus = 200;
  const complete = await f.request(prepareBody({ item_id: retry.data.item.id, expected_version: retry.data.item.version, retry: true }));
  assert.equal(complete.data.item.status, 'approval_pending');
  assert.equal(complete.data.item.review_snapshot.legal_hold, true);
  assert.equal((await f.request(publishBody(complete.data.item))).status, 409);
  assert.equal(f.state.putCount, 0);
});

test('an explicit replacement can save under the verified account for the same Google review', async () => {
  const f = workflowFixture();
  const initial = await saveDraft(f);
  f.rows[0].status = 'published';
  f.rows[0].review_snapshot.edited_review = true;
  f.setRemoteReply(REPLY);
  const result = await f.request({
    action: 'save_draft', ...TARGET, account_id: '789', item_id: initial.id,
    expected_version: initial.version, edit_published: true, draft_source: 'manual',
    reply_text: 'Only an internal replacement draft'
  });
  assert.equal(result.status, 200);
  assert.equal(f.rows.length, 1);
  assert.equal(result.data.item.account_id, '789');
  assert.equal(result.data.item.expected_reply, REPLY);
  assert.equal(result.data.item.status, 'approval_pending');
  assert.equal(result.data.item.review_snapshot.manual_replacement, true);
  assert.equal(result.data.item.review_snapshot.edited_review, undefined);
});

test('accepted replacement consults Google moderation despite a stale direct reply without resending', async () => {
  const previous = 'Previous Google reply';
  for (const [state, status] of [['APPROVED','published'], ['PENDING','publish_unknown'], ['REJECTED','publish_failed']]) {
    const f = workflowFixture();
    const verify = await approvedVerification(f);
    f.rows[0].expected_reply = previous;
    f.rows[0].review_snapshot.google_reply_accepted = true;
    f.setRemoteReply(previous);
    f.state.listResponse = (_, remote) => Response.json({reviews:[{...remote, reviewReply:{comment:REPLY, reviewReplyState:state}}]});
    const result = await f.request(verify);
    assert.equal(result.data.item.status, status);
    assert.equal(result.data.item.review_snapshot.verification_source, 'reviews.list');
    assert.equal(f.state.putCount, 0);
  }
});

test('review queue hands the same record and current draft version to the coordinator', async () => {
  const f = workflowFixture();
  const draft = await saveDraft(f);
  const queue = async () => {
    const result = await f.request({ action: 'workflow_list', branch_id: BRANCH });
    assert.equal(result.status, 200);
    return reviewHandoffs(result.data.items);
  };

  const [first] = await queue();
  assert.equal(first.recordId, draft.id);
  assert.equal(first.version, draft.version);
  assert.equal(first.to, 'COO');

  const revised = await saveDraft(f, {
    item_id: draft.id, expected_version: draft.version, reply_text: 'Düzeltilen örnek yanıt.',
  });
  const [current] = await queue();
  assert.equal(current.id, first.id);
  assert.equal(current.version, revised.version);
  assert.equal(revised.version, draft.version + 1);
  assert.equal((await f.request(publishBody(draft))).status, 409);
  assert.equal(f.state.putCount, 0);
});

test('coordinator receipt survives a queue reload, is idempotent, and expires on draft revision', async () => {
  const f = workflowFixture();
  const draft = await saveDraft(f);
  const action = {
    action: 'acknowledge_review_handoff', branch_id: BRANCH,
    item_id: draft.id, expected_version: draft.version, received_by: OTHER,
  };
  const list = () => f.request({ action: 'workflow_list', branch_id: BRANCH });
  const before = await list();
  assert.equal(before.data.can_acknowledge, true);
  assert.equal(reviewHandoffs(before.data.items)[0].receipt, null);
  const calls = f.calls.length;
  const results = await Promise.all([f.request(action), f.request(action)]);
  for (const result of results) assert.equal(result.status, 200);
  const { receipt } = results[0].data;
  assert.deepEqual(results[1].data.receipt, receipt);
  assert.equal(receipt.received_by, OWNER);
  assert.equal(receipt.version, draft.version);
  assert.equal(f.rows[0].version, draft.version);
  assert.equal(f.rows[0].approved_at, null);
  assert.equal(f.calls.length, calls);
  const attemptedWrites = f.mutations.length;
  assert.deepEqual((await f.request(action)).data.receipt, receipt);
  assert.equal(f.mutations.length, attemptedWrites);
  assert.deepEqual(reviewHandoffs((await list()).data.items)[0].receipt, receipt);

  const revised = await saveDraft(f, {
    item_id: draft.id, expected_version: draft.version, reply_text: 'Düzeltilen örnek yanıt.',
  });
  assert.equal((await f.request(action)).status, 409);
  assert.equal(reviewHandoffs((await list()).data.items)[0].receipt, null);
  assert.equal((await f.request({ ...action, expected_version: revised.version })).status, 200);
  assert.equal(f.state.putCount, 0);
});

test('review receipt rejects unauthorized users and completed tasks', async () => {
  const f = workflowFixture();
  const draft = await saveDraft(f);
  const body = { action: 'acknowledge_review_handoff', branch_id: BRANCH, item_id: draft.id, expected_version: draft.version };
  const unauthorized = workflowFixture({ userId: OTHER });
  unauthorized.rows.push(clone(f.rows[0]));
  assert.equal((await unauthorized.request(body)).status, 403);
  assert.equal(unauthorized.mutations.length, 0);
  f.rows[0].status = 'published';
  assert.equal((await f.request(body)).status, 409);
  assert.equal(f.rows[0].review_snapshot.coordinator_receipt, undefined);
  assert.equal(f.state.putCount, 0);
});
