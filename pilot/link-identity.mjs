// Run on the homeserver after independently verifying ownership of both identities.
const [user, subject, confirmation] = process.argv.slice(2);
const name = process.env.PILOT_MATRIX_NAME ?? 'hexfield.local';
const token = process.env.PILOT_IDENTITY_ADMIN_TOKEN;
if (!token || !/^@[^\s:]{1,255}:/.test(user ?? '') || user.slice(user.indexOf(':') + 1) !== name ||
    !subject || subject.length > 255 || confirmation !== '--verified-both-identities') {
  throw new Error('Supply the verified Matrix user ID, OIDC subject, and --verified-both-identities. Set the private identity admin token in the environment.');
}
const endpoint = 'http://127.0.0.1:8008/_synapse/admin/v2/users/' + encodeURIComponent(user);
const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
const request = (method, body) => fetch(endpoint, {
  method, headers, body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(8000),
});
const lookup = await request('GET');
if (!lookup.ok) throw new Error('The existing Matrix account could not be verified.');
const account = await lookup.json();
if (account.name !== user || account.deactivated || account.is_guest || account.admin || !Array.isArray(account.external_ids)) {
  throw new Error('Only an active, non-admin Matrix account can be linked.');
}
const provider = 'oidc-hexfield';
const current = account.external_ids.find(item => item.auth_provider === provider);
if (current && current.external_id !== subject) throw new Error('This account already has a different identity for that provider.');
if (!current) {
  const saved = await request('PUT', { external_ids: [...account.external_ids, { auth_provider: provider, external_id: subject }] });
  if (saved.status !== 200) throw new Error('Synapse did not update the existing account. Check for a subject collision.');
}
console.log('Verified OIDC identity linked to the existing Matrix account.');
