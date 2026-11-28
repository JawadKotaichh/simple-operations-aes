const day = 86_400_000;

function number(env, name, fallback, min, max) {
  const value = Number(env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error('Invalid ' + name);
  return value;
}

export function loadPolicy(env = process.env) {
  const maxShareHours = number(env, 'MAX_SHARE_HOURS', 168, 1, 720);
  return Object.freeze({
    maxDevices: number(env, 'MAX_TRUSTED_DEVICES', 5, 1, 50),
    maxParticipants: number(env, 'MAX_GROUP_PARTICIPANTS', 25, 2, 100),
    maxShareHours,
    shareHours: number(env, 'DEFAULT_SHARE_HOURS', 24, 1, maxShareHours),
    accessRetention: number(env, 'SHARE_ACCESS_DAYS', 7, 1, 30) * day,
    versionRetention: number(env, 'VAULT_VERSION_DAYS', 30, 1, 90) * day,
    quotaBytes: number(env, 'CIPHERTEXT_QUOTA_MIB', 250, 1, 1024) * 1024 * 1024,
  });
}
