'use strict';

const {
  X509Certificate,
  createHash,
  createPrivateKey,
  createPublicKey,
  createSign,
  createVerify,
  randomBytes,
} = require('node:crypto');
const { DEVICE_ID, SyncAccessError, fail } = require('./wardriver-sync-auth');

const MAX_CSR_PEM_BYTES = 8192;
const DEFAULT_CERT_DAYS = 90;
const MIN_CERT_DAYS = 1;
const MAX_CERT_DAYS = 365;
const CLOCK_SKEW_SECONDS = 60;

// DER OIDs (value bytes only, without tag/length)
const OID_RSA_ENCRYPTION = Buffer.from([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01]);
const OID_SHA256_WITH_RSA = Buffer.from([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]);
const OID_COMMON_NAME = Buffer.from([0x55, 0x04, 0x03]);
const OID_SUBJECT_KEY_ID = Buffer.from([0x55, 0x1d, 0x0e]);
const OID_KEY_USAGE = Buffer.from([0x55, 0x1d, 0x0f]);
const OID_BASIC_CONSTRAINTS = Buffer.from([0x55, 0x1d, 0x13]);
const OID_AUTHORITY_KEY_ID = Buffer.from([0x55, 0x1d, 0x23]);
const OID_EXT_KEY_USAGE = Buffer.from([0x55, 0x1d, 0x25]);
const OID_CLIENT_AUTH = Buffer.from([0x2b, 0x06, 0x01, 0x05, 0x05, 0x07, 0x03, 0x02]);

function derLen(length) {
  if (length < 0x80) return Buffer.from([length]);
  const octets = [];
  let n = length;
  while (n > 0) { octets.unshift(n & 0xff); n >>>= 8; }
  return Buffer.from([0x80 | octets.length, ...octets]);
}

function derNode(tag, content) {
  const body = Buffer.isBuffer(content) ? content : Buffer.concat(content);
  return Buffer.concat([Buffer.from([tag]), derLen(body.length), body]);
}

const derSeq = (items) => derNode(0x30, items);
const derSet = (items) => derNode(0x31, items);
const derOid = (bytes) => derNode(0x06, bytes);
const derNull = () => Buffer.from([0x05, 0x00]);
const derOctet = (bytes) => derNode(0x04, bytes);
const derBitString = (bytes, unusedBits = 0) => derNode(0x03, [Buffer.from([unusedBits]), bytes]);
const derUtf8 = (text) => derNode(0x0c, Buffer.from(text, 'utf8'));
const derContext = (num, content, constructed = true) => derNode((constructed ? 0xa0 : 0x80) | num, content);

function derInt(value) {
  let buf = Buffer.isBuffer(value) ? value : Buffer.from([value]);
  while (buf.length > 1 && buf[0] === 0 && (buf[1] & 0x80) === 0) buf = buf.subarray(1);
  if (buf[0] & 0x80) buf = Buffer.concat([Buffer.from([0x00]), buf]);
  return derNode(0x02, buf);
}

function derTime(epochSeconds) {
  const d = new Date(epochSeconds * 1000);
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const year = d.getUTCFullYear();
  const body = `${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  if (year >= 1950 && year <= 2049) return derNode(0x17, Buffer.from(`${pad(year % 100)}${body}`, 'ascii'));
  return derNode(0x18, Buffer.from(`${pad(year, 4)}${body}`, 'ascii'));
}

function readDerElement(buf, offset) {
  if (offset >= buf.length) fail(400, 'invalid_csr');
  const tag = buf[offset];
  let pos = offset + 1;
  if (pos >= buf.length) fail(400, 'invalid_csr');
  let length = buf[pos++];
  if (length & 0x80) {
    const count = length & 0x7f;
    if (count < 1 || count > 3 || pos + count > buf.length) fail(400, 'invalid_csr');
    length = 0;
    for (let i = 0; i < count; i += 1) length = (length << 8) | buf[pos++];
  }
  const end = pos + length;
  if (end > buf.length) fail(400, 'invalid_csr');
  return { tag, start: offset, headerEnd: pos, end, value: buf.subarray(pos, end), raw: buf.subarray(offset, end) };
}

function readDerChildren(buf, start, end) {
  const children = [];
  let pos = start;
  while (pos < end) {
    const el = readDerElement(buf, pos);
    children.push(el);
    pos = el.end;
  }
  if (pos !== end) fail(400, 'invalid_csr');
  return children;
}

function decodePem(pem, label, maxBytes) {
  if (typeof pem !== 'string' || pem.length > maxBytes) fail(400, 'invalid_csr');
  const trimmed = pem.trim();
  const re = new RegExp(`^-----BEGIN ${label}-----\\r?\\n([A-Za-z0-9+/=\\r\\n]+)-----END ${label}-----$`);
  const match = re.exec(trimmed);
  if (!match) fail(400, 'invalid_csr');
  const clean = match[1].replace(/\s+/g, '');
  if (!clean || clean.length % 4 !== 0) fail(400, 'invalid_csr');
  const der = Buffer.from(clean, 'base64');
  if (der.toString('base64') !== clean) fail(400, 'invalid_csr');
  return der;
}

function encodePem(der, label) {
  const b64 = der.toString('base64');
  const lines = [];
  for (let i = 0; i < b64.length; i += 64) lines.push(b64.slice(i, i + 64));
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

function spkiBitStringSha1(spkiDer) {
  const seq = readDerElement(spkiDer, 0);
  if (seq.tag !== 0x30 || seq.end !== spkiDer.length) fail(503, 'cert_issuance_unavailable');
  const parts = readDerChildren(spkiDer, seq.headerEnd, seq.end);
  if (parts.length !== 2 || parts[1].tag !== 0x03 || parts[1].value.length < 2 || parts[1].value[0] !== 0) {
    fail(503, 'cert_issuance_unavailable');
  }
  return createHash('sha1').update(parts[1].value.subarray(1)).digest();
}

function extractCertSubjectDer(certDer) {
  const root = readDerElement(certDer, 0);
  const top = readDerChildren(certDer, root.headerEnd, root.end);
  const tbs = top[0];
  const fields = readDerChildren(certDer, tbs.headerEnd, tbs.end);
  const offset = fields[0]?.tag === 0xa0 ? 1 : 0;
  // TBSCertificate: [version], serial, sigAlg, issuer, validity, subject
  const subject = fields[offset + 4];
  if (!subject || subject.tag !== 0x30) fail(503, 'cert_issuance_unavailable');
  return subject.raw;
}

function readCsrParts(csrDer) {
  const root = readDerElement(csrDer, 0);
  if (root.tag !== 0x30 || root.end !== csrDer.length) fail(400, 'invalid_csr');
  const top = readDerChildren(csrDer, root.headerEnd, root.end);
  if (top.length !== 3 || top[0].tag !== 0x30 || top[1].tag !== 0x30 || top[2].tag !== 0x03) {
    fail(400, 'invalid_csr');
  }
  return top;
}

function readCsrAlgorithm(csrDer, sigAlg, sigBits) {
  const algFields = readDerChildren(csrDer, sigAlg.headerEnd, sigAlg.end);
  const validOid = algFields.length >= 1 && algFields[0].tag === 0x06 && algFields[0].value.equals(OID_SHA256_WITH_RSA);
  if (!validOid || sigBits.value.length < 2 || sigBits.value[0] !== 0) fail(400, 'invalid_csr');
  return sigBits.value.subarray(1);
}

function readCsrSpki(csrDer, cri) {
  const criFields = readDerChildren(csrDer, cri.headerEnd, cri.end);
  const validVersion = criFields.length >= 3 && criFields[0].tag === 0x02 && criFields[0].value.equals(Buffer.from([0x00]));
  if (!validVersion || criFields[1].tag !== 0x30 || criFields[2].tag !== 0x30) fail(400, 'invalid_csr');
  return criFields[2].raw;
}

function parseAndVerifyCsr(csrPem, expectedPublicKeySpki) {
  const csrDer = decodePem(csrPem, 'CERTIFICATE REQUEST', MAX_CSR_PEM_BYTES);
  const [cri, sigAlg, sigBits] = readCsrParts(csrDer);
  const signature = readCsrAlgorithm(csrDer, sigAlg, sigBits);
  const spkiDer = readCsrSpki(csrDer, cri);
  if (spkiDer.toString('base64url') !== expectedPublicKeySpki) fail(403, 'csr_key_mismatch');
  const publicKey = createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
  const verifier = createVerify('RSA-SHA256');
  verifier.update(cri.raw);
  if (!verifier.verify(publicKey, signature)) fail(400, 'invalid_csr');
  return { spkiDer, publicKey };
}

function readApiOrigin(value) {
  if (value === undefined || value === '') return undefined;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    fail(503, 'cert_issuance_unavailable');
  }
  if (url.port && url.port !== '8443') fail(503, 'cert_issuance_unavailable');
  return url.origin;
}

function readIssuerConfig(env = process.env) {
  const certPem = env.BSS_WARDRIVER_MTLS_ISSUER_CERT_PEM;
  const keyPem = env.BSS_WARDRIVER_MTLS_ISSUER_KEY_PEM;
  if (!certPem && !keyPem) return null;
  try {
    if (typeof certPem !== 'string' || typeof keyPem !== 'string') fail(503, 'cert_issuance_unavailable');
    const caCert = new X509Certificate(certPem);
    const signingKey = createPrivateKey({ key: keyPem, format: 'pem' });
    const derivedPub = createPublicKey(signingKey);
    if (!caCert.publicKey.export({ format: 'der', type: 'spki' }).equals(derivedPub.export({ format: 'der', type: 'spki' }))) {
      fail(503, 'cert_issuance_unavailable');
    }
    if (!caCert.ca) fail(503, 'cert_issuance_unavailable');
    const daysRaw = env.BSS_WARDRIVER_MTLS_CERT_DAYS ?? String(DEFAULT_CERT_DAYS);
    if (!/^[1-9][0-9]{0,2}$/.test(daysRaw)) fail(503, 'cert_issuance_unavailable');
    const certDays = Number(daysRaw);
    if (certDays < MIN_CERT_DAYS || certDays > MAX_CERT_DAYS) fail(503, 'cert_issuance_unavailable');
    const apiOrigin = readApiOrigin(env.BSS_WARDRIVER_MTLS_API_ORIGIN);
    return Object.freeze({
      caCert,
      issuerCertPem: certPem.trim() + '\n',
      issuerSubjectDer: extractCertSubjectDer(caCert.raw),
      issuerKeyId: spkiBitStringSha1(caCert.publicKey.export({ format: 'der', type: 'spki' })),
      signingKey,
      certDays,
      apiOrigin,
    });
  } catch (error) {
    if (error instanceof SyncAccessError) throw error;
    fail(503, 'cert_issuance_unavailable');
  }
}

function buildExtension(oid, valueDer, critical = false) {
  const items = [derOid(oid)];
  if (critical) items.push(derNode(0x01, Buffer.from([0xff])));
  items.push(derOctet(valueDer));
  return derSeq(items);
}

function buildExtensions(spkiDer, issuerKeyId) {
  const subjectKeyId = spkiBitStringSha1(spkiDer);
  return derContext(3, [derSeq([
    buildExtension(OID_BASIC_CONSTRAINTS, derSeq([]), true),
    buildExtension(OID_KEY_USAGE, derBitString(Buffer.from([0x80]), 7), true),
    buildExtension(OID_EXT_KEY_USAGE, derSeq([derOid(OID_CLIENT_AUTH)]), false),
    buildExtension(OID_SUBJECT_KEY_ID, derOctet(subjectKeyId), false),
    buildExtension(OID_AUTHORITY_KEY_ID, derSeq([derContext(0, issuerKeyId, false)]), false),
  ])]);
}

function randomSerial() {
  const bytes = randomBytes(16);
  bytes[0] = (bytes[0] & 0x7f) | 0x01;
  return bytes;
}

function issueClientCertificate({ csrPem, expectedPublicKeySpki, deviceId, issuerConfig, now = Math.floor(Date.now() / 1000) }) {
  if (!issuerConfig) fail(503, 'cert_issuance_unavailable');
  if (!DEVICE_ID.test(deviceId || '')) fail(400, 'invalid_request');
  const { spkiDer } = parseAndVerifyCsr(csrPem, expectedPublicKeySpki);
  const notBeforeEpoch = now - CLOCK_SKEW_SECONDS;
  const notAfterEpoch = now + issuerConfig.certDays * 86400;
  const serial = randomSerial();
  const sha256RsaAlg = derSeq([derOid(OID_SHA256_WITH_RSA), derNull()]);
  const subject = derSeq([derSet([derSeq([derOid(OID_COMMON_NAME), derUtf8(deviceId)])])]);
  const tbs = derSeq([
    derContext(0, [derInt(2)]),
    derInt(serial),
    sha256RsaAlg,
    issuerConfig.issuerSubjectDer,
    derSeq([derTime(notBeforeEpoch), derTime(notAfterEpoch)]),
    subject,
    spkiDer,
    buildExtensions(spkiDer, issuerConfig.issuerKeyId),
  ]);
  const signer = createSign('RSA-SHA256');
  signer.update(tbs);
  const sig = signer.sign(issuerConfig.signingKey);
  const certDer = derSeq([tbs, sha256RsaAlg, derBitString(sig, 0)]);
  const certificatePem = encodePem(certDer, 'CERTIFICATE');
  const parsed = new X509Certificate(certificatePem);
  if (!parsed.verify(issuerConfig.caCert.publicKey)) fail(503, 'cert_issuance_unavailable');
  const fingerprintSha256 = createHash('sha256').update(certDer).digest('hex');
  return {
    certificatePem,
    issuerCertPem: issuerConfig.issuerCertPem,
    fingerprintSha256,
    serialHex: serial.toString('hex'),
    notBefore: new Date(notBeforeEpoch * 1000).toISOString(),
    notAfter: new Date(notAfterEpoch * 1000).toISOString(),
    ...(issuerConfig.apiOrigin ? { apiOrigin: issuerConfig.apiOrigin } : {}),
  };
}

function buildCsrPem({ commonName, publicKey, privateKey }) {
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  const subject = derSeq([derSet([derSeq([derOid(OID_COMMON_NAME), derUtf8(commonName)])])]);
  const cri = derSeq([derInt(0), subject, spkiDer, derContext(0, [])]);
  const signer = createSign('RSA-SHA256');
  signer.update(cri);
  const sig = signer.sign(privateKey);
  const sha256RsaAlg = derSeq([derOid(OID_SHA256_WITH_RSA), derNull()]);
  return encodePem(derSeq([cri, sha256RsaAlg, derBitString(sig, 0)]), 'CERTIFICATE REQUEST');
}

function generateSelfSignedCa({ commonName = 'Blue Swallow Wardriver Issuing CA', validDays = 3650, publicKey, privateKey, now = Math.floor(Date.now() / 1000) }) {
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  const keyId = spkiBitStringSha1(spkiDer);
  const serial = randomSerial();
  const sha256RsaAlg = derSeq([derOid(OID_SHA256_WITH_RSA), derNull()]);
  const subject = derSeq([derSet([derSeq([derOid(OID_COMMON_NAME), derUtf8(commonName)])])]);
  const basicCa = derSeq([derNode(0x01, Buffer.from([0xff])), derInt(0)]);
  const keyUsageCa = derBitString(Buffer.from([0x06]), 1); // keyCertSign (5) + cRLSign (6)
  const exts = derContext(3, [derSeq([
    buildExtension(OID_BASIC_CONSTRAINTS, basicCa, true),
    buildExtension(OID_KEY_USAGE, keyUsageCa, true),
    buildExtension(OID_SUBJECT_KEY_ID, derOctet(keyId), false),
    buildExtension(OID_AUTHORITY_KEY_ID, derSeq([derContext(0, keyId, false)]), false),
  ])]);
  const tbs = derSeq([
    derContext(0, [derInt(2)]),
    derInt(serial),
    sha256RsaAlg,
    subject,
    derSeq([derTime(now - 60), derTime(now + validDays * 86400)]),
    subject,
    spkiDer,
    exts,
  ]);
  const signer = createSign('RSA-SHA256');
  signer.update(tbs);
  const sig = signer.sign(privateKey);
  return encodePem(derSeq([tbs, sha256RsaAlg, derBitString(sig, 0)]), 'CERTIFICATE');
}

module.exports = {
  DEFAULT_CERT_DAYS,
  MAX_CSR_PEM_BYTES,
  OID_RSA_ENCRYPTION,
  buildCsrPem,
  generateSelfSignedCa,
  issueClientCertificate,
  parseAndVerifyCsr,
  readIssuerConfig,
};
