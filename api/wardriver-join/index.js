'use strict';

const { SyncAccessError, exactKeys, fail, parseBody, readConfig } = require('../_lib/wardriver-sync-auth');
const { createSyncStore } = require('../_lib/wardriver-sync-store');
const { createDevelopmentStore, validateManifest } = require('../_lib/wardriver-development-store');

const JOIN_ACTIONS = new Set(['preview', 'apk']);
const PRIVATE_HEADERS = Object.freeze({
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Type': 'application/json; charset=utf-8',
});

function response(status, body, headers = {}) {
  return { status, headers: { ...PRIVATE_HEADERS, ...headers }, body };
}

function errorResponse(context, error) {
  const status = error instanceof SyncAccessError ? error.status : 503;
  const code = error instanceof SyncAccessError ? error.code : 'join_unavailable';
  if (status >= 500) context.log?.error?.('Wardriver join flow is unavailable.');
  return response(status, { ok: false, error: { code } });
}

async function readOptionalApkRelease(env, createDevStore) {
  if (!env.BSS_WARDRIVER_DEVELOPMENT_SIGNER_SHA256 || !env.BSS_WARDRIVER_DEVELOPMENT_STORAGE_CONNECTION_STRING) {
    return null;
  }
  try {
    const devStore = createDevStore({ env });
    const release = validateManifest(await devStore.getRelease(), env.BSS_WARDRIVER_DEVELOPMENT_SIGNER_SHA256);
    return { devStore, release };
  } catch {
    return null;
  }
}

async function handlePreview(preview, env, createDevStore) {
  const dev = await readOptionalApkRelease(env, createDevStore);
  const apk = dev ? {
    versionName: dev.release.versionName,
    versionCode: dev.release.versionCode,
    fileName: dev.release.apk.fileName,
    sizeBytes: dev.release.apk.sizeBytes,
    sha256: dev.release.apk.sha256,
  } : null;
  return response(200, {
    ok: true,
    groupId: preview.groupId,
    ...(preview.label ? { label: preview.label } : {}),
    expiresAt: preview.expiresAt,
    enrollUrl: preview.enrollUrl,
    apk,
  });
}

async function handleApk(env, createDevStore) {
  const dev = await readOptionalApkRelease(env, createDevStore);
  if (!dev) fail(503, 'apk_unavailable');
  const downloadUrl = await dev.devStore.createDownloadUrl(dev.release, dev.release.apk.fileName);
  return response(200, {
    ok: true,
    downloadUrl,
    versionName: dev.release.versionName,
    versionCode: dev.release.versionCode,
    fileName: dev.release.apk.fileName,
    sizeBytes: dev.release.apk.sizeBytes,
    sha256: dev.release.apk.sha256,
  });
}

async function handle(context, req, {
  env = process.env,
  createStore = createSyncStore,
  createDevStore = createDevelopmentStore,
  now = () => Math.floor(Date.now() / 1000),
} = {}) {
  if (String(req?.method || '').toUpperCase() !== 'POST') {
    context.res = response(405, { ok: false, error: { code: 'method_not_allowed' } }, { Allow: 'POST' });
    return;
  }
  const action = req?.params?.action;
  if (!JOIN_ACTIONS.has(action)) {
    context.res = response(404, { ok: false, error: { code: 'route_not_found' } });
    return;
  }
  try {
    const config = readConfig(env);
    const body = parseBody(req);
    if (!exactKeys(body, ['invitation'])) fail(400, 'invalid_request');
    const preview = await createStore({ config, env, now }).previewInvitation(body.invitation);
    context.res = action === 'preview'
      ? await handlePreview(preview, env, createDevStore)
      : await handleApk(env, createDevStore);
  } catch (error) {
    context.res = errorResponse(context, error);
  }
}

module.exports = (context, req) => handle(context, req);
module.exports._internals = { handle };
