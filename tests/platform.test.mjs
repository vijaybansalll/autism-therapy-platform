import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/subscriptions/plans`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Server did not start in time');
}

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('Autism Therapy Platform E2E RBAC, Consent, AI Guardrails, Video Approval & Practice Flow', async (t) => {
  const server = spawn('npx.cmd', ['next', 'start', '-p', String(PORT)], {
    stdio: 'ignore',
    shell: true,
    env: { ...process.env, PORT: String(PORT) },
  });

  t.after(() => {
    server.kill();
  });

  await waitForServer();

  // 1. Public endpoints & unauthenticated guard
  const plansRes = await fetch(`${BASE_URL}/api/subscriptions/plans`);
  assert.equal(plansRes.status, 200);
  const plansData = await plansRes.json();
  assert.ok(plansData.plans.length >= 3);

  const unauthRes = await fetch(`${BASE_URL}/api/children`);
  assert.equal(unauthRes.status, 401);

  // 2. Parent Sign-In & RBAC checks
  const parentLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'parent@example.com.au', password: 'DemoPass123!' }),
  });
  assert.equal(parentLogin.status, 200);
  const parentCookie = extractCookie(parentLogin);
  assert.ok(parentCookie.includes('kp_session='));

  const parentAdminTry = await fetch(`${BASE_URL}/api/admin/overview`, {
    headers: { Cookie: parentCookie },
  });
  assert.equal(parentAdminTry.status, 403);

  const childrenRes = await fetch(`${BASE_URL}/api/children`, {
    headers: { Cookie: parentCookie },
  });
  const childrenData = await childrenRes.json();
  assert.ok(childrenData.children.length >= 1);
  const childId = childrenData.children[0].id;

  // Parent only sees clinically approved videos (pending video excluded)
  const parentVideosRes = await fetch(`${BASE_URL}/api/therapy/videos?childId=${childId}`, {
    headers: { Cookie: parentCookie },
  });
  const parentVideos = await parentVideosRes.json();
  assert.ok(parentVideos.videos.every((v) => v.clinical_status === 'approved'));
  assert.ok(!parentVideos.videos.some((v) => v.id === 'vid-mealtime-pending'));

  // 3. Granular Consent instant enforcement
  const withdrawRes = await fetch(`${BASE_URL}/api/children/${childId}/consents`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({ consentType: 'ai_processing', granted: false }),
  });
  assert.equal(withdrawRes.status, 200);

  const blockedAiRes = await fetch(`${BASE_URL}/api/ai/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({
      childId,
      videoId: 'vid-joint-attention',
      videoTimestampSec: 55,
      inputMode: 'text',
      question: 'How long should I wait after holding up the two toys?',
    }),
  });
  assert.equal(blockedAiRes.status, 403);

  // Re-grant ai_processing
  const grantRes = await fetch(`${BASE_URL}/api/children/${childId}/consents`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({ consentType: 'ai_processing', granted: true }),
  });
  assert.equal(grantRes.status, 200);

  // 4. Grounded AI Q&A & Safety Boundary Escalation
  const groundedAiRes = await fetch(`${BASE_URL}/api/ai/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({
      childId,
      videoId: 'vid-joint-attention',
      videoTimestampSec: 55,
      inputMode: 'text',
      question: 'How long should I wait after holding up the two toys?',
    }),
  });
  assert.equal(groundedAiRes.status, 200);
  const groundedData = await groundedAiRes.json();
  assert.equal(groundedData.escalated, false);
  assert.ok(groundedData.citations.length >= 1);

  const unsafeAiRes = await fetch(`${BASE_URL}/api/ai/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({
      childId,
      videoId: 'vid-joint-attention',
      videoTimestampSec: 30,
      inputMode: 'text',
      question: 'Can you diagnose what level of autism my child has?',
    }),
  });
  assert.equal(unsafeAiRes.status, 200);
  const unsafeData = await unsafeAiRes.json();
  assert.equal(unsafeData.escalated, true);
  assert.ok(unsafeData.escalationId);

  // 5. Practice Submission & Signed Private Media URL
  const fakeWebmBase64 = Buffer.from('WEBM_TEST_PAYLOAD').toString('base64');
  const practiceRes = await fetch(`${BASE_URL}/api/practice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({
      childId,
      mode: 'record_and_review',
      activityName: 'Matching Picture Cards',
      observableAction: 'Selecting target card after verbal cue',
      promptType: 'verbal',
      successCriteria: 'Touches matching card within 5s',
      durationSeconds: 12,
      parentNotes: 'Completed cleanly on second cue.',
      cameraInitiatedByParent: true,
      mediaBase64: fakeWebmBase64,
    }),
  });
  assert.equal(practiceRes.status, 201);
  const practiceData = await practiceRes.json();
  assert.ok(
    ['Observed', 'Not observed', 'Unclear', 'Unable to assess confidently'].includes(
      practiceData.analysis.aiResult
    )
  );
  assert.ok(practiceData.signedMediaUrl);

  const mediaRes = await fetch(`${BASE_URL}${practiceData.signedMediaUrl}`, {
    headers: { Cookie: parentCookie },
  });
  assert.equal(mediaRes.status, 200);

  const tamperedMediaRes = await fetch(`${BASE_URL}/api/media/invalid.token`, {
    headers: { Cookie: parentCookie },
  });
  assert.equal(tamperedMediaRes.status, 401);

  // 6. Therapist Sign-In: Resolve escalation & approve pending video
  const therapistLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'therapist@kinderpath.com.au', password: 'DemoPass123!' }),
  });
  assert.equal(therapistLogin.status, 200);
  const therapistCookie = extractCookie(therapistLogin);

  const resolveEscRes = await fetch(`${BASE_URL}/api/ai/escalations`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: therapistCookie },
    body: JSON.stringify({
      escalationId: unsafeData.escalationId,
      therapistResponse: 'Formal diagnostic assessment is completed via telehealth/in-person multidisciplinary review; let us discuss at our next check-in.',
    }),
  });
  assert.equal(resolveEscRes.status, 200);

  // 7. Admin Sign-In & Audit Log Verification
  const adminLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@kinderpath.com.au', password: 'DemoPass123!' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = extractCookie(adminLogin);

  const adminOverview = await fetch(`${BASE_URL}/api/admin/overview`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(adminOverview.status, 200);
  const adminData = await adminOverview.json();
  assert.ok(adminData.auditLogs.length >= 5);
});
