const statusEl = document.getElementById('joinStatus');
const stepsEl = document.getElementById('joinSteps');
const metaEl = document.getElementById('joinMeta');
const apkStep = document.getElementById('apkStep');
const apkMeta = document.getElementById('apkMeta');
const downloadBtn = document.getElementById('downloadApkBtn');
const enrollLink = document.getElementById('enrollLink');
const copyEnrollBtn = document.getElementById('copyEnrollBtn');

const MESSAGES = Object.freeze({
  invitation_invalid: 'This invitation link is invalid or expired. Ask the owner for a fresh link.',
  invitation_used: 'This single-use invitation has already been claimed by a phone.',
  group_full: 'This private group has reached its maximum number of active phones.',
});

function readInvitationToken() {
  const hash = window.location.hash.replace(/^#/, '').trim();
  if (/^[A-Za-z0-9_-]{43}$/.test(hash)) return hash;
  const params = new URLSearchParams(hash);
  const fromHash = params.get('token') || params.get('invite') || '';
  return /^[A-Za-z0-9_-]{43}$/.test(fromHash) ? fromHash : '';
}

const invitation = readInvitationToken();
let currentEnrollUrl = '';

async function init() {
  if (!invitation) {
    statusEl.textContent = MESSAGES.invitation_invalid;
    return;
  }
  try {
    const res = await fetch('/api/wardriver-join/preview', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitation }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.enrollUrl?.startsWith('wardriver://enroll?')) {
      statusEl.textContent = MESSAGES[data?.error?.code] || 'Invitation service is currently unavailable.';
      return;
    }
    currentEnrollUrl = data.enrollUrl;
    enrollLink.href = currentEnrollUrl;
    const expiry = new Date(data.expiresAt * 1000).toLocaleString();
    metaEl.textContent = `Group ${data.groupId}${data.label ? ` · ${data.label}` : ''} · expires ${expiry}`;
    if (data.apk) {
      const mb = (data.apk.sizeBytes / (1024 * 1024)).toFixed(1);
      apkMeta.textContent = `Wardriver ${data.apk.versionName} (${mb} MB) · SHA-256 ${data.apk.sha256.slice(0, 16)}…`;
      apkStep.hidden = false;
    } else {
      apkMeta.textContent = 'Install Blue Swallow Wardriver first, then continue to Step 2.';
      downloadBtn.hidden = true;
    }
    statusEl.textContent = 'Invitation verified.';
    stepsEl.hidden = false;
  } catch {
    statusEl.textContent = 'Could not verify this invitation. Check your connection and reload.';
  }
}

downloadBtn.addEventListener('click', async () => {
  downloadBtn.disabled = true;
  statusEl.textContent = 'Preparing APK download…';
  try {
    const res = await fetch('/api/wardriver-join/apk', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitation }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.downloadUrl) {
      if (Object.hasOwn(MESSAGES, data?.error?.code)) {
        stepsEl.hidden = true;
        currentEnrollUrl = '';
        enrollLink.removeAttribute('href');
      }
      statusEl.textContent = MESSAGES[data?.error?.code] || 'APK download is temporarily unavailable.';
      return;
    }
    statusEl.textContent = `Downloading ${data.fileName}…`;
    window.location.assign(data.downloadUrl);
  } catch {
    statusEl.textContent = 'Could not start APK download.';
  } finally {
    downloadBtn.disabled = false;
  }
});

copyEnrollBtn.addEventListener('click', async () => {
  if (!currentEnrollUrl) return;
  await navigator.clipboard.writeText(currentEnrollUrl);
  statusEl.textContent = 'Enrollment link copied.';
});

void init();
