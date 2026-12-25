import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { X509Certificate, createHash, generateKeyPairSync } from 'node:crypto';
import { device, fixture, signRequest, fakeStorage, invoke, enroll } from './fixtures/wardriver-sync.mjs';

const require = createRequire(import.meta.url);
const csrIssuer = require('../api/_lib/wardriver-csr-issuer');
const { createSyncStore, STATE_BLOB } = require('../api/_lib/wardriver-sync-store');
const { createHandler: createOwnerInvitesHandler } = require('../api/owner-wardriver-invites/index.js')._internals;
const { handle: handleJoin } = require('../api/wardriver-join/index.js')._internals;

function makeCaEnv(f) {
  const caPair = generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 65537 });
  const caCertPem = csrIssuer.generateSelfSignedCa({
    publicKey: caPair.publicKey,
    privateKey: caPair.privateKey,
    now: f.now(),
  });
  const caKeyPem = caPair.privateKey.export({ format: 'pem', type: 'pkcs8' });
  return {
    caCert: new X509Certificate(caCertPem),
    env: {
      ...f.env,
      BLUE_SWALLOW_PUBLIC_ORIGIN: 'https://fixture.invalid',
      BSS_WARDRIVER_MTLS_ISSUER_CERT_PEM: caCertPem,
      BSS_WARDRIVER_MTLS_ISSUER_KEY_PEM: caKeyPem,
      BSS_WARDRIVER_MTLS_CERT_DAYS: '90',
      BSS_WARDRIVER_MTLS_API_ORIGIN: 'https://api.fixture.invalid:8443',
    },
  };
}

function makeFakeDevStore() {
  const signer = 'a'.repeat(64);
  const commit = 'b'.repeat(40);
  const apkSha = 'c'.repeat(64);
  const release = {
    schemaVersion: 1,
    kind: 'wardriver-vnext-development-release',
    channel: 'private-vnext',
    packageId: 'co.blueswallow.wardriver.vnext',
    buildType: 'development',
    versionCode: 20,
    versionName: '0.6.0-dev',
    sourceCommit: commit,
    buildRunId: '12345-1',
    publishedAt: '2026-12-25T00:00:00Z',
    signerSha256: signer,
    apk: {
      blobName: `wardriver/development/vnext/releases/20/${commit}/wardriver-vnext-20.apk`,
      fileName: 'wardriver-vnext-20.apk',
      sizeBytes: 12345678,
      sha256: apkSha,
    },
    extensions: [{
      id: 'pilot',
      name: 'Pilot',
      version: '1.0',
      blobName: `wardriver/development/vnext/releases/20/${commit}/pilot.fap`,
      fileName: 'pilot.fap',
      sizeBytes: 4096,
      sha256: 'd'.repeat(64),
      md5: 'e'.repeat(32),
      firmwareVersion: '1.0.0',
      apiMajor: 1,
      apiMinor: 0,
      sourceCommit: commit,
    }],
  };
  return {
    env: {
      BSS_WARDRIVER_DEVELOPMENT_SIGNER_SHA256: signer,
      BSS_WARDRIVER_DEVELOPMENT_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=devstore;AccountKey=ZmFrZQ==;EndpointSuffix=core.windows.net',
    },
    createDevStore: () => ({
      getRelease: async () => release,
      createDownloadUrl: async (_rel, fileName) => `https://devstore.blob.core.windows.net/dev/${fileName}?sv=2024-11-04&sig=fixture`,
    }),
  };
}

test('CSR issuer verifies proof-of-possession, key binding, and signs verifiable clientAuth leaf cert', () => {
  const f = fixture();
  const { caCert, env } = makeCaEnv(f);
  const issuerConfig = csrIssuer.readIssuerConfig(env);
  const friend = device();
  const csrPem = csrIssuer.buildCsrPem({
    commonName: friend.deviceId,
    publicKey: friend.publicKey,
    privateKey: friend.privateKey,
  });

  const issued = csrIssuer.issueClientCertificate({
    csrPem,
    expectedPublicKeySpki: friend.publicKeySpki,
    deviceId: friend.deviceId,
    issuerConfig,
    now: f.now(),
  });
  const leaf = new X509Certificate(issued.certificatePem);
  assert.equal(leaf.verify(caCert.publicKey), true);
  assert.equal(leaf.ca, false);
  assert.equal(leaf.subject, `CN=${friend.deviceId}`);
  assert.equal(createHash('sha256').update(leaf.raw).digest('hex'), issued.fingerprintSha256);
  assert.equal(issued.apiOrigin, 'https://api.fixture.invalid:8443');

  const other = device();
  assert.throws(() => csrIssuer.issueClientCertificate({
    csrPem,
    expectedPublicKeySpki: other.publicKeySpki,
    deviceId: other.deviceId,
    issuerConfig,
    now: f.now(),
  }), { code: 'csr_key_mismatch' });

  const tampered = csrPem.replace(/A/g, (ch, idx) => (idx > 60 && idx < 90 ? 'B' : ch));
  assert.throws(() => csrIssuer.parseAndVerifyCsr(tampered, friend.publicKeySpki), { code: 'invalid_csr' });
});

test('owner web invite mints /join share link, previews APK download, enrolls friend, and issues CSR cert', async () => {
  const f = fixture();
  const { caCert, env: caEnv } = makeCaEnv(f);
  const dev = makeFakeDevStore();
  const env = { ...caEnv, ...dev.env };
  const storage = fakeStorage();
  const createStore = ({ config, env: storeEnv, now }) => createSyncStore({
    config, env: storeEnv, serviceClient: storage.service, now,
  });

  const ownerHandler = createOwnerInvitesHandler({
    authorize: () => ({ ok: true }),
    mode: () => 'entra',
    env,
    createStore,
    now: f.now,
  });

  // 1. Owner mints a friend/family share link via /api/owner-wardriver-invites
  const createCtx = {};
  await ownerHandler(createCtx, {
    method: 'POST',
    headers: { origin: 'https://fixture.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ label: 'S26', expiresInSeconds: 3600 }),
  });
  assert.equal(createCtx.res.status, 200);
  const { invitation, invitationHash, shareUrl, enrollUrl } = createCtx.res.body.invite;
  assert.equal(shareUrl, `https://fixture.invalid/join#${invitation}`);
  assert.ok(enrollUrl.startsWith('wardriver://enroll?'));

  // Raw token never appears in GET list or control blob
  const listCtx = {};
  await ownerHandler(listCtx, { method: 'GET', headers: {} });
  assert.equal(listCtx.res.status, 200);
  assert.equal(listCtx.res.body.certIssuanceConfigured, true);
  assert.equal(listCtx.res.body.apkDownloadConfigured, true);
  assert.equal(listCtx.res.body.invitations[0].invitationHash, invitationHash);
  assert.equal(listCtx.res.body.invitations[0].label, 'S26');
  assert.equal(JSON.stringify(listCtx.res.body).includes(invitation), false);
  assert.equal(storage.entries.get(STATE_BLOB).bytes.toString().includes(invitation), false);

  // 2. Friend opens /join -> preview & APK download succeed with valid invite token
  const previewCtx = {};
  await handleJoin(previewCtx, {
    method: 'POST', params: { action: 'preview' }, body: JSON.stringify({ invitation }),
  }, { env, createStore, createDevStore: dev.createDevStore, now: f.now });
  assert.equal(previewCtx.res.status, 200);
  assert.equal(previewCtx.res.body.enrollUrl, enrollUrl);
  assert.equal(previewCtx.res.body.apk.versionName, '0.6.0-dev');

  const apkCtx = {};
  await handleJoin(apkCtx, {
    method: 'POST', params: { action: 'apk' }, body: JSON.stringify({ invitation }),
  }, { env, createStore, createDevStore: dev.createDevStore, now: f.now });
  assert.equal(apkCtx.res.status, 200);
  assert.match(apkCtx.res.body.downloadUrl, /^https:\/\/devstore\.blob\.core\.windows\.net\//);

  // 3. Friend enrolls in Wardriver with their own device key
  const friend = device();
  const joined = await enroll(f, storage, friend, invitation, 'S26');
  assert.equal(joined.status, 200);

  // Consumed invite cannot preview or download APK anymore
  const usedCtx = {};
  await handleJoin(usedCtx, {
    method: 'POST', params: { action: 'preview' }, body: JSON.stringify({ invitation }),
  }, { env, createStore, createDevStore: dev.createDevStore, now: f.now });
  assert.equal(usedCtx.res.status, 409);
  assert.equal(usedCtx.res.body.error.code, 'invitation_used');

  // 4. Enrolled friend (non-owner!) submits PKCS#10 CSR and gets a valid CA-signed client cert
  const csrPem = csrIssuer.buildCsrPem({
    commonName: friend.deviceId,
    publicKey: friend.publicKey,
    privateKey: friend.privateKey,
  });
  const certRes = await invoke(f, 'cert', await signRequest(f, friend, 'cert', { csrPem }), { storage, env });
  assert.equal(certRes.status, 200);
  const leaf = new X509Certificate(certRes.body.certificate.certificatePem);
  assert.equal(leaf.verify(caCert.publicKey), true);
  assert.equal(leaf.subject, `CN=${friend.deviceId}`);

  // 5. Revoking the friend blocks future CSR cert renewal
  const revokeRes = await invoke(f, 'revoke', await signRequest(f, f.owner, 'revoke', {
    targetDeviceId: friend.deviceId,
    acceptedThrough: { sequence: 0, commitHash: null },
  }), { storage, env });
  assert.equal(revokeRes.status, 200);
  const deniedCert = await invoke(f, 'cert', await signRequest(f, friend, 'cert', { csrPem }), { storage, env });
  assert.equal(deniedCert.status, 403);
  assert.equal(deniedCert.body.error.code, 'not_member');
});

test('owner invites endpoint rejects cross-origin mutations and supports revoking unused invites', async () => {
  const f = fixture();
  const { env } = makeCaEnv(f);
  const storage = fakeStorage();
  const createStore = ({ config, env: storeEnv, now }) => createSyncStore({
    config, env: storeEnv, serviceClient: storage.service, now,
  });
  const ownerHandler = createOwnerInvitesHandler({
    authorize: () => ({ ok: true }),
    mode: () => 'entra',
    env,
    createStore,
    now: f.now,
  });

  const badOrigin = {};
  await ownerHandler(badOrigin, {
    method: 'POST',
    headers: { origin: 'https://evil.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(badOrigin.res.status, 403);

  const created = {};
  await ownerHandler(created, {
    method: 'POST',
    headers: { origin: 'https://fixture.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ label: 'Guest' }),
  });
  assert.equal(created.res.status, 200);
  const { invitation, invitationHash } = created.res.body.invite;

  const delCtx = {};
  await ownerHandler(delCtx, {
    method: 'DELETE',
    headers: { origin: 'https://fixture.invalid', 'content-type': 'application/json' },
    body: JSON.stringify({ invitationHash }),
  });
  assert.equal(delCtx.res.status, 200);

  const previewAfter = {};
  await handleJoin(previewAfter, {
    method: 'POST', params: { action: 'preview' }, body: JSON.stringify({ invitation }),
  }, { env, createStore, now: f.now });
  assert.equal(previewAfter.res.status, 403);
  assert.equal(previewAfter.res.body.error.code, 'invitation_invalid');
});
