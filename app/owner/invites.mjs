const statusEl = document.getElementById('inviteStatus');
const workspace = document.getElementById('inviteWorkspace');
const form = document.getElementById('createInviteForm');
const labelInput = document.getElementById('inviteLabel');
const expirySelect = document.getElementById('inviteExpiry');
const createBtn = document.getElementById('createInviteBtn');
const createdBox = document.getElementById('createdInviteBox');
const createdShareInput = document.getElementById('createdShareUrl');
const copyShareBtn = document.getElementById('copyShareUrlBtn');
const copyEnrollBtn = document.getElementById('copyEnrollUrlBtn');
const groupMeta = document.getElementById('groupMeta');
const deviceList = document.getElementById('deviceList');
const invitationList = document.getElementById('invitationList');

let lastEnrollUrl = '';
let lastInvitationHash = '';

function clearShareLink() {
  createdBox.hidden = true;
  createdShareInput.value = '';
  lastEnrollUrl = '';
  lastInvitationHash = '';
}

function formatTime(epochSeconds) {
  return new Date(epochSeconds * 1000).toLocaleString();
}

function renderDevices(data) {
  groupMeta.textContent = `${data.groupId} · ${data.activeDeviceCount}/${data.maxDevices} active devices · CSR certs ${data.certIssuanceConfigured ? 'enabled' : 'not configured'} · APK ${data.apkDownloadConfigured ? 'ready' : 'not configured'}`;
  deviceList.textContent = '';
  for (const device of data.devices) {
    const li = document.createElement('li');
    li.style.cssText = 'padding: var(--sp-2) var(--sp-3); border: 1px solid var(--line); border-radius: var(--radius); display: grid; gap: 2px;';
    const title = document.createElement('strong');
    title.textContent = `${device.displayName}${device.isOwner ? ' (owner)' : ''} · ${device.status}`;
    const meta = document.createElement('span');
    meta.className = 'meta-rail';
    const certText = device.mtlsCert ? ` · cert ${device.mtlsCert.fingerprintSha256.slice(0, 12)} exp ${new Date(device.mtlsCert.notAfter).toLocaleDateString()}` : '';
    meta.textContent = `${device.deviceId.slice(0, 16)}…${certText}`;
    li.append(title, meta);
    deviceList.append(li);
  }
}

function renderInvitations(data) {
  invitationList.textContent = '';
  if (!data.invitations.length) {
    const empty = document.createElement('li');
    empty.className = 'meta-rail';
    empty.textContent = 'No active invitations.';
    invitationList.append(empty);
    return;
  }
  for (const invite of data.invitations) {
    const li = document.createElement('li');
    li.style.cssText = 'padding: var(--sp-2) var(--sp-3); border: 1px solid var(--line); border-radius: var(--radius); display: flex; justify-content: space-between; align-items: center; gap: var(--sp-2); flex-wrap: wrap;';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = invite.label || `Invite ${invite.invitationHash.slice(0, 10)}…`;
    const meta = document.createElement('div');
    meta.className = 'meta-rail';
    meta.textContent = invite.consumedBy
      ? `Used by ${invite.consumedByName || invite.consumedBy.slice(0, 12)}`
      : `Expires ${formatTime(invite.expiresAt)}`;
    info.append(title, meta);
    li.append(info);
    if (!invite.consumedBy) {
      const revokeBtn = document.createElement('button');
      revokeBtn.type = 'button';
      revokeBtn.textContent = 'Revoke';
      revokeBtn.style.cssText = 'min-height: var(--touch-min); padding: 0 var(--sp-3); border: 1px solid var(--line); border-radius: var(--radius); background: transparent; color: var(--ink); cursor: pointer;';
      revokeBtn.addEventListener('click', () => void revokeInvite(invite.invitationHash));
      li.append(revokeBtn);
    }
    invitationList.append(li);
  }
}

async function loadState() {
  const res = await fetch('/api/owner-wardriver-invites', { credentials: 'same-origin', cache: 'no-store' });
  if (res.status === 401 || res.status === 403) {
    window.location.replace('/owner?returnTo=%2Fowner%2Finvites');
    return;
  }
  const data = await res.json();
  if (!res.ok || !data.ok) {
    statusEl.textContent = `Invite management unavailable (${data?.error?.code || res.status}).`;
    return;
  }
  statusEl.textContent = 'Signed in as owner.';
  workspace.hidden = false;
  renderDevices(data);
  renderInvitations(data);
}

async function revokeInvite(invitationHash) {
  statusEl.textContent = 'Revoking invitation…';
  const res = await fetch('/api/owner-wardriver-invites', {
    method: 'DELETE',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ invitationHash }),
  });
  if (!res.ok) {
    statusEl.textContent = 'Could not revoke invitation.';
    return;
  }
  if (invitationHash === lastInvitationHash) clearShareLink();
  await loadState();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearShareLink();
  createBtn.disabled = true;
  statusEl.textContent = 'Generating invite link…';
  try {
    const payload = { expiresInSeconds: Number(expirySelect.value) };
    const trimmed = labelInput.value.trim();
    if (trimmed) payload.label = trimmed;
    const res = await fetch('/api/owner-wardriver-invites', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      statusEl.textContent = `Could not create invite (${data?.error?.code || res.status}).`;
      return;
    }
    createdShareInput.value = data.invite.shareUrl;
    lastEnrollUrl = data.invite.enrollUrl;
    lastInvitationHash = data.invite.invitationHash;
    createdBox.hidden = false;
    labelInput.value = '';
    statusEl.textContent = 'Invite link ready.';
    await loadState();
  } catch {
    statusEl.textContent = 'Could not reach the invite service.';
  } finally {
    createBtn.disabled = false;
  }
});

copyShareBtn.addEventListener('click', async () => {
  if (!createdShareInput.value) return;
  await navigator.clipboard.writeText(createdShareInput.value);
  statusEl.textContent = 'Share link copied.';
});

copyEnrollBtn.addEventListener('click', async () => {
  if (!lastEnrollUrl) return;
  await navigator.clipboard.writeText(lastEnrollUrl);
  statusEl.textContent = 'Wardriver deep link copied.';
});

void loadState();
