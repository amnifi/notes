import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM envelope for secrets at rest, such as each user's AI provider
 * keys. The master key is `SECRETS_ENCRYPTION_KEY`, 32 bytes as base64
 * (`openssl rand -base64 32`).
 *
 * Wire format (base64): `[version:1][nonce:12][ciphertext][tag:16]`. The
 * version byte leaves room for a future master-key rotation.
 */

const CURRENT_VERSION = 1;
const NONCE_LENGTH = 12;
const TAG_LENGTH = 16;
const ENV_VAR = "SECRETS_ENCRYPTION_KEY";

function masterKey(): Buffer {
  const value = process.env[ENV_VAR];
  if (!value) {
    throw new Error(
      `${ENV_VAR} is not set. Generate one with \`openssl rand -base64 32\`.`,
    );
  }
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) {
    throw new Error(`${ENV_VAR} must decode to 32 bytes (AES-256).`);
  }
  return key;
}

/** Whether secrets can be sealed at all, so pages can say so up front. */
export function secretboxConfigured() {
  try {
    masterKey();
    return true;
  } catch {
    return false;
  }
}

/** Corrupt, truncated, or sealed under a different master key. */
export class SecretboxDecryptError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "SecretboxDecryptError";
  }
}

export function encryptString(plaintext: string): string {
  const nonce = randomBytes(NONCE_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), nonce);
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(plaintext, "utf8")),
    cipher.final(),
  ]);
  return Buffer.concat([
    Buffer.from([CURRENT_VERSION]),
    nonce,
    ciphertext,
    cipher.getAuthTag(),
  ]).toString("base64");
}

export function decryptString(encoded: string): string {
  const payload = Buffer.from(encoded, "base64");
  if (payload.length < 1 + NONCE_LENGTH + TAG_LENGTH) {
    throw new SecretboxDecryptError("secretbox payload is too short");
  }
  if (payload[0] !== CURRENT_VERSION) {
    throw new SecretboxDecryptError(
      `unsupported secretbox version: ${payload[0]}`,
    );
  }
  const nonce = payload.subarray(1, 1 + NONCE_LENGTH);
  const tag = payload.subarray(payload.length - TAG_LENGTH);
  const ciphertext = payload.subarray(
    1 + NONCE_LENGTH,
    payload.length - TAG_LENGTH,
  );
  const decipher = createDecipheriv("aes-256-gcm", masterKey(), nonce);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch (error) {
    throw new SecretboxDecryptError(
      `secretbox payload does not authenticate under ${ENV_VAR}`,
      { cause: error },
    );
  }
}
