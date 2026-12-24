import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The other suite mocks firebase-admin, so it cannot see that the real package loads and works.
// This one mocks nothing. It runs the function in its own Node process with require() of
// ES modules off, which is how some serverless hosts run it.

// Built from the path: under jsdom a URL relative to this file would be an http address
const functionUrl = pathToFileURL(resolve(process.cwd(), 'netlify/functions/delete-account.js')).href;

// A service account made up for this run: the key is generated here and belongs to no project
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const serviceAccount = {
  project_id: 'made-up-project',
  client_email: 'load-test@made-up-project.iam.gserviceaccount.com',
  private_key: privateKey,
};

function callFunction(event) {
  const script = `
    const { handler } = await import(${JSON.stringify(functionUrl)});
    const response = await handler(${JSON.stringify(event)});
    process.stdout.write('\\nRESPONSE ' + JSON.stringify(response) + '\\n');
  `;
  const child = spawnSync(
    process.execPath,
    ['--no-experimental-require-module', '--input-type=module', '--eval', script],
    {
      encoding: 'utf8',
      timeout: 30000,
      // Only what the function needs, so that no real credential of this machine reaches it
      env: { PATH: process.env.PATH, FIREBASE_SERVICE_ACCOUNT: JSON.stringify(serviceAccount) },
    }
  );

  const line = child.stdout.split('\n').find(text => text.startsWith('RESPONSE '));
  if (!line) throw new Error(`The function did not answer:\n${child.stderr}`);
  return JSON.parse(line.slice('RESPONSE '.length));
}

describe('delete-account function with the real firebase-admin', () => {
  it('loads and answers a GET with 405', () => {
    expect(callFunction({ httpMethod: 'GET', headers: {} }).statusCode).toBe(405);
  }, 40000);

  // A made-up token is refused while it is decoded, before any call to a project
  it('answers a made-up token with 401, not 500', () => {
    const response = callFunction({ httpMethod: 'POST', headers: { authorization: 'Bearer made-up-token' } });

    expect(JSON.parse(response.body).error).toBe('Unauthorized: Failed to verify authentication token.');
    expect(response.statusCode).toBe(401);
  }, 40000);
});
