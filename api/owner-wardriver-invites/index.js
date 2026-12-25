'use strict';

const { authMode } = require('../shared/owner-session.cjs');
const { requireOperatorToken } = require('../_lib/operator-auth');
const { header } = require('../_lib/viewer-session');
const { readIssuerConfig } = require('../_lib/wardriver-csr-issuer');
const { SyncAccessError, exactKeys, fail, parseBody, readConfig } = require('../_lib/wardriver-sync-auth');
const { createSyncStore } = require('../_lib/wardriver-sync-store');

const PRIVATE_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  Vary: 'Cookie, Authorization, X-Blue-Swallow-Operator-Token',
});

function response(status, body, extra = {}) {
  return { status, headers: { ...PRIVATE_HEADERS, ...extra }, body };
}

function authorizeOwner(context, req, { mode, authorize, env }) {
  if (!['entra', 'password'].includes(mode())) {
    context.res = response(403, { ok: false, error: { code: 'owner_required' } });
    return false;
  }
  if (!authorize(context, req).ok) return false;
  const method = String(req?.method || '').toUpperCase();
  if (!['GET', 'POST', 'DELETE'].includes(method)) {
    context.res = response(405, { ok: false, error: { code: 'method_not_allowed' } }, { Allow: 'GET, POST, DELETE' });
    return false;
  }
  if (method !== 'GET') {
    if (!env.BLUE_SWALLOW_PUBLIC_ORIGIN || header(req, 'origin') !== env.BLUE_SWALLOW_PUBLIC_ORIGIN) {
      context.res = response(403, { ok: false, error: { code: 'origin_forbidden' } });
      return false;
    }
    if (header(req, 'content-type').split(';')[0].trim().toLowerCase() !== 'application/json') {
      context.res = response(415, { ok: false, error: { code: 'unsupported_media_type' } });
      return false;
    }
  }
  return true;
}

function publicOrigin(config, env) {
  return (env.BLUE_SWALLOW_PUBLIC_ORIGIN || new URL(config.endpoint).origin).replace(/\/$/, '');
}

function certIssuanceReady(env) {
  try { return Boolean(readIssuerConfig(env)); } catch { return false; }
}

function apkDownloadReady(env) {
  return Boolean(env.BSS_WARDRIVER_DEVELOPMENT_SIGNER_SHA256 && env.BSS_WARDRIVER_DEVELOPMENT_STORAGE_CONNECTION_STRING);
}

async function handleAction(method, req, store, config, env) {
  if (method === 'GET') {
    const state = await store.listOwnerInvitations();
    return response(200, {
      ok: true,
      ...state,
      certIssuanceConfigured: certIssuanceReady(env),
      apkDownloadConfigured: apkDownloadReady(env),
    });
  }
  const body = parseBody(req);
  if (method === 'POST') {
    if (!exactKeys(body, [], ['expiresInSeconds', 'label'])) fail(400, 'invalid_request');
    const invite = await store.createOwnerInvitation({
      expiresInSeconds: body.expiresInSeconds ?? 86400,
      label: body.label,
    });
    const shareUrl = `${publicOrigin(config, env)}/join#${encodeURIComponent(invite.invitation)}`;
    return response(200, { ok: true, invite: { ...invite, shareUrl } });
  }
  if (!exactKeys(body, ['invitationHash'])) fail(400, 'invalid_request');
  const result = await store.revokeOwnerInvitation(body.invitationHash);
  return response(200, { ok: true, ...result });
}

function createHandler({
  authorize = requireOperatorToken,
  mode = authMode,
  env = process.env,
  createStore = createSyncStore,
  now = () => Math.floor(Date.now() / 1000),
} = {}) {
  return async (context, req) => {
    if (!authorizeOwner(context, req, { mode, authorize, env })) return;
    try {
      const config = readConfig(env);
      const store = createStore({ config, env, now });
      const method = String(req?.method || '').toUpperCase();
      context.res = await handleAction(method, req, store, config, env);
    } catch (error) {
      const status = error instanceof SyncAccessError ? error.status : 503;
      const code = error instanceof SyncAccessError ? error.code : 'sync_unavailable';
      if (status >= 500) context.log?.error?.('Owner Wardriver invites endpoint is unavailable.');
      context.res = response(status, { ok: false, error: { code } });
    }
  };
}

module.exports = createHandler();
module.exports._internals = { createHandler };
