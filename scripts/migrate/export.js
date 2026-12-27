/**
 * Step 1 of the move: copies every account and every document of a Firebase project to a folder. It only reads.
 *
 * Usage: GOOGLE_APPLICATION_CREDENTIALS=<service account file> node scripts/migrate/export.js --project <id> --out <new folder>
 *
 * The folder holds emails, password hashes and notes. Keep it out of the repository, which is public, and safe: it is
 * the backup too.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { encode } from './convert.js';

// What Firebase gives instead of a hash to a service account that may not read hashes
const REDACTED = Buffer.from('REDACTED').toString('base64');

const isInRepository = (folder) => {
  for (let current = path.resolve(folder); ; current = path.dirname(current)) {
    if (existsSync(path.join(current, '.git'))) return true;
    if (path.dirname(current) === current) return false;
  }
};

function openProject(project) {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    initializeApp({ projectId: project });
    return null;
  }
  const file = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  const account = file && JSON.parse(readFileSync(file, 'utf8'));
  // The credentials decide what is read, so a file of another project would copy the wrong data
  if (account && account.project_id !== project) throw new Error(`The service account belongs to "${account.project_id}", not to "${project}"`);
  const credential = account ? cert(account) : applicationDefault();
  initializeApp({ credential, projectId: project });
  return credential;
}

async function readUsers() {
  const users = [];
  for (let pageToken; ;) {
    const page = await getAuth().listUsers(1000, pageToken);
    page.users.forEach(user => users.push({
      uid: user.uid,
      email: user.email ?? null,
      emailVerified: user.emailVerified,
      displayName: user.displayName ?? null,
      photoURL: user.photoURL ?? null,
      disabled: user.disabled,
      providers: user.providerData.map(provider => provider.providerId),
      customClaims: user.customClaims ?? {},
      createdAt: user.metadata.creationTime,
      lastSignInAt: user.metadata.lastSignInTime,
      passwordHash: user.passwordHash ?? null,
      passwordSalt: user.passwordSalt ?? null
    }));
    pageToken = page.pageToken;
    if (!pageToken) return users;
  }
}

/** The settings that belong to the password hashes. The same as "Password hash parameters" in the Firebase console */
async function readHashConfig(credential, project) {
  const { access_token: token } = await credential.getAccessToken();
  const response = await fetch(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`The password settings could not be read (HTTP ${response.status}). The service account needs the role "Firebase Authentication Admin".`);
  const { algorithm, signerKey, saltSeparator, rounds, memoryCost } = (await response.json()).signIn?.hashConfig ?? {};
  if (algorithm !== 'SCRYPT' || !signerKey || !saltSeparator || !rounds || !memoryCost) throw new Error('The password settings are not complete');
  return { signerKey, saltSeparator, rounds, memoryCost };
}

/** Every document below a collection. listDocuments() also finds one that was never written but has sub-collections */
async function readCollection(collection, documents) {
  const refs = await collection.listDocuments();
  for (let i = 0; i < refs.length; i += 100) {
    const snapshots = await getFirestore().getAll(...refs.slice(i, i + 100));
    for (const snapshot of snapshots) {
      if (snapshot.exists) documents.push({ path: snapshot.ref.path, data: encode(snapshot.data()) });
    }
    // A few at a time: each one is a request
    for (let j = 0; j < snapshots.length; j += 20) {
      await Promise.all(snapshots.slice(j, j + 20).map(async ({ ref }) => {
        for (const inner of await ref.listCollections()) await readCollection(inner, documents);
      }));
    }
  }
}

async function main() {
  const { project, out } = parseArgs({ options: { project: { type: 'string' }, out: { type: 'string' } } }).values;
  if (!project || !out) throw new Error('Usage: node scripts/migrate/export.js --project <id> --out <new folder>');
  if (existsSync(out)) throw new Error(`${out} exists already. Give a new folder, so that no earlier copy is replaced.`);
  if (isInRepository(out)) throw new Error('The copy holds personal data. Give a folder outside of any repository.');

  const credential = openProject(project);
  const users = await readUsers();
  const withPassword = users.filter(user => user.passwordHash);
  if (withPassword.some(user => user.passwordHash === REDACTED || !user.passwordSalt) && credential) {
    throw new Error('Firebase did not give the password hashes. The service account needs the role "Firebase Authentication Admin".');
  }
  const hashConfig = credential && withPassword.length > 0 ? await readHashConfig(credential, project) : null;

  const documents = [];
  for (const collection of await getFirestore().listCollections()) await readCollection(collection, documents);
  documents.sort((a, b) => (a.path < b.path ? -1 : 1));

  const content = JSON.stringify({ project, exportedAt: new Date().toISOString(), hashConfig, users, documents });
  mkdirSync(out, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(out, 'dump.json'), content, { mode: 0o600, flag: 'wx' });
  writeFileSync(path.join(out, 'dump.sha256'), createHash('sha256').update(content).digest('hex'), { mode: 0o600, flag: 'wx' });

  const kinds = {};
  documents.forEach(({ path: name }) => {
    const kind = name.split('/').filter((_, i) => i % 2 === 0).join('/');
    kinds[kind] = (kinds[kind] ?? 0) + 1;
  });
  console.log(`Project ${project}: ${users.length} accounts, ${withPassword.length} with a password, ${documents.length} documents.`);
  Object.entries(kinds).forEach(([kind, count]) => console.log(`  ${kind}: ${count}`));
  console.log(`Saved in ${path.resolve(out)}`);
}

main().catch((error) => {
  console.error(`Failed, nothing was saved: ${error.message}`);
  process.exitCode = 1;
});
