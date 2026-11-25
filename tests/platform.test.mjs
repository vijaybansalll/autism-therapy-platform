import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_DB_PATH = './data/test-platform.db';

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

test('Autism Therapy Platform E2E RBAC, Role Separation, Consent, AI Guardrails, Notifications & Practice Flow', async (t) => {
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(`${TEST_DB_PATH}${suffix}`, { force: true });
  }

  const server = spawn('bun', ['--bun', './node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    env: { ...process.env, PORT: String(PORT), DATABASE_PATH: TEST_DB_PATH },
  });
  let serverErr = '';
  server.stderr.on('data', (d) => { serverErr += d.toString(); });

  t.after(async () => {
    server.kill();
    await new Promise((r) => setTimeout(r, 250));
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        fs.rmSync(`${TEST_DB_PATH}${suffix}`, { force: true });
      } catch {
        // Windows file handle may take a moment to release
      }
    }
    if (serverErr.trim()) console.error('SERVER STDERR:', serverErr);
  });

  await waitForServer();

  // 1. Public endpoints (Plans, General Assistant, Contact) & unauthenticated guard
  const plansRes = await fetch(`${BASE_URL}/api/subscriptions/plans`);
  assert.equal(plansRes.status, 200);
  const plansData = await plansRes.json();
  assert.ok(plansData.plans.length >= 3);

  const pubAiRes = await fetch(`${BASE_URL}/api/public-assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'How do NDIS plans and consents work?' }),
  });
  assert.equal(pubAiRes.status, 200);
  const pubAiData = await pubAiRes.json();
  assert.ok(pubAiData.answer.length > 20);

  const contactRes = await fetch(`${BASE_URL}/api/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Test Parent',
      email: 'visitor@example.com.au',
      stateTerritory: 'NSW',
      topic: 'Plans & NDIS Invoicing',
      message: 'Enquiring about plan-managed invoices.',
    }),
  });
  assert.equal(contactRes.status, 201);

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
  const childrenBody = await childrenRes.text();
  assert.equal(childrenRes.status, 200, `Unexpected /api/children status ${childrenRes.status}: ${childrenBody}`);
  const childrenData = JSON.parse(childrenBody);
  assert.ok(childrenData.children.length >= 1);
  const childId = childrenData.children[0].id;

  // Child Assent update (PDF Page 10)
  const assentRes = await fetch(`${BASE_URL}/api/children/${childId}/assent`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({ assentStatus: 'explained_and_assented' }),
  });
  assert.equal(assentRes.status, 200);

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

  const blockedAiRes = await fetch(`${BASE_URL}/api/ai/chat`, {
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

  const grantRes = await fetch(`${BASE_URL}/api/children/${childId}/consents`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({ consentType: 'ai_processing', granted: true }),
  });
  assert.equal(grantRes.status, 200);

  // 4. Grounded AI Q&A (/api/ai/chat & /api/ai/voice) + Safety Boundary Escalation
  const groundedAiRes = await fetch(`${BASE_URL}/api/ai/voice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: parentCookie },
    body: JSON.stringify({
      childId,
      videoId: 'vid-joint-attention',
      videoTimestampSec: 55,
      inputMode: 'voice',
      question: 'How long should I wait after holding up the two toys?',
    }),
  });
  assert.equal(groundedAiRes.status, 200);
  const groundedData = await groundedAiRes.json();
  assert.equal(groundedData.escalated, false);
  assert.ok(groundedData.citations.length >= 1);
  assert.equal(typeof groundedData.citations[0].startSec, 'number');

  const unsafeAiRes = await fetch(`${BASE_URL}/api/ai/chat`, {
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

  // Verify notification created for parent
  const notifsRes = await fetch(`${BASE_URL}/api/notifications`, {
    headers: { Cookie: parentCookie },
  });
  assert.equal(notifsRes.status, 200);
  const notifsData = await notifsRes.json();
  assert.ok(notifsData.notifications.some((n) => n.category === 'ai_escalation'));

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

  // 6. Content Manager Separation of Duties (PDF Page 7)
  const contentLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'content@kinderpath.com.au', password: 'DemoPass123!' }),
  });
  assert.equal(contentLogin.status, 200);
  const contentCookie = extractCookie(contentLogin);

  const uploadRes = await fetch(`${BASE_URL}/api/therapy/videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: contentCookie },
    body: JSON.stringify({
      title: 'Visual Morning Schedule Draft',
      category: 'Daily Living Skills',
      targetAudience: 'Parents of young children',
      planTierRequired: 'foundation',
      durationSeconds: 120,
    }),
  });
  assert.equal(uploadRes.status, 201);
  const uploadedVid = await uploadRes.json();

  // Content manager MUST be blocked from clinical approval!
  const contentApproveAttempt = await fetch(
    `${BASE_URL}/api/therapy/videos/${uploadedVid.videoId}/approve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: contentCookie },
      body: JSON.stringify({ decision: 'approved', clinicalNotes: 'Attempting unauthorized approval' }),
    }
  );
  assert.equal(contentApproveAttempt.status, 403);

  // 7. Therapist CAN clinically approve & resolve escalations
  const therapistLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'therapist@kinderpath.com.au', password: 'DemoPass123!' }),
  });
  assert.equal(therapistLogin.status, 200);
  const therapistCookie = extractCookie(therapistLogin);

  const therapistApprove = await fetch(
    `${BASE_URL}/api/therapy/videos/${uploadedVid.videoId}/approve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: therapistCookie },
      body: JSON.stringify({
        decision: 'approved',
        clinicalNotes: 'Clinically reviewed and approved.',
      }),
    }
  );
  assert.equal(therapistApprove.status, 200);
  const approveData = await therapistApprove.json();
  assert.ok(approveData.chunksIndexed > 0);

  const resolveEscRes = await fetch(`${BASE_URL}/api/ai/escalations`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: therapistCookie },
    body: JSON.stringify({
      escalationId: unsafeData.escalationId,
      therapistResponse: 'Let us discuss diagnostic pathways in our upcoming session.',
    }),
  });
  assert.equal(resolveEscRes.status, 200);

  // 8. Admin Sign-In & Audit Log + Enquiries Verification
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
  assert.ok(adminData.enquiries.length >= 1);
});
