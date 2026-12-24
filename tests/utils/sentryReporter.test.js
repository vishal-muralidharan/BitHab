import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { createSentryReporter, scrubText } from '../../src/utils/sentryReporter';

// A made-up DSN: fetch is replaced below, so nothing leaves the test
const DSN = 'https://abc123@o1.ingest.example.test/42';
const UID = 'Zk3uidOfARealLookingUser99';

/** The event of each envelope that the SDK handed to fetch. */
function sentEvents() {
  return fetch.mock.calls.flatMap(([, init]) => {
    const lines = String(init.body).split('\n').filter(Boolean).map((line) => JSON.parse(line));
    return lines.flatMap((line, i) => (line.type === 'event' ? [lines[i + 1]] : []));
  });
}

describe('scrubText', () => {
  it('removes document paths, emails and quoted text', () => {
    expect(scrubText(`No document to update: projects/p/databases/(default)/documents/users/${UID}/notes/2026-12-24`))
      .toBe('No document to update: projects/p/databases/(default)/documents/users/[removed]');
    expect(scrubText(`Unsupported field value (found in document users/${UID})`)).not.toContain(UID);
    expect(scrubText('no account for ada@example.test today')).toBe('no account for [email] today');
    expect(scrubText('Unexpected token, "my private note" is not valid JSON')).not.toContain('private');
  });

  it('keeps the part that helps to find the bug', () => {
    expect(scrubText("Cannot read properties of undefined (reading 'map')"))
      .toBe("Cannot read properties of undefined (reading 'map')");
  });
});

describe('createSentryReporter', () => {
  // One mock for the whole file: the SDK keeps the first fetch it finds
  beforeAll(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
  });

  afterAll(() => vi.unstubAllGlobals());

  beforeEach(() => fetch.mockClear());

  afterEach(() => window.history.replaceState(null, '', '/'));

  it('sends nothing before the first error', async () => {
    createSentryReporter(DSN);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the error with its source and code', async () => {
    const send = createSentryReporter(DSN);
    await send(Object.assign(new Error('save failed'), { code: 'permission-denied' }), { source: 'GoalContext' });

    await vi.waitFor(() => expect(sentEvents()).toHaveLength(1));
    const [event] = sentEvents();
    expect(event.exception.values[0]).toMatchObject({ type: 'Error', value: 'save failed' });
    expect(event.tags).toMatchObject({ source: 'GoalContext', code: 'permission-denied', runtime: 'browser' });
  });

  it('sends no personal data', async () => {
    window.history.replaceState(null, '', '/notes?email=ada@example.test#secret-hash');
    console.info('typed text in the console');
    const send = createSentryReporter(DSN);
    const err = Object.assign(new Error(`Missing users/${UID}/notes/1 for ada@example.test`), { note: 'typed text' });
    await send(err, { source: 'NoteContext', content: 'typed text' });

    await vi.waitFor(() => expect(sentEvents()).toHaveLength(1));
    const body = fetch.mock.calls.map(([, init]) => String(init.body)).join('\n');
    for (const secret of [UID, 'ada@example.test', 'typed text', 'secret-hash', 'email=']) {
      expect(body).not.toContain(secret);
    }
    expect(body).not.toContain('"infer_ip":"auto"');
    const [event] = sentEvents();
    expect(event.user).toBeUndefined();
    expect(event.breadcrumbs).toBeUndefined();
    expect(event.request.url).toMatch(/\/notes$/);
    expect(Object.keys(event.request.headers ?? {})).toEqual(['User-Agent']);
  });

  it('sends no address of the previous page', async () => {
    const referrer = vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://elsewhere.test/page?q=typed');
    const send = createSentryReporter(DSN);
    await send(new Error('failed'), { source: 'test' });

    await vi.waitFor(() => expect(sentEvents()).toHaveLength(1));
    expect(Object.keys(sentEvents()[0].request.headers)).toEqual(['User-Agent']);
    expect(JSON.stringify(sentEvents())).not.toContain('elsewhere.test');
    referrer.mockRestore();
  });

  it('sends only the type of a rejected value that is not an error', async () => {
    const send = createSentryReporter(DSN);
    await send({ title: 'typed text' }, { source: 'unhandledrejection' });

    await vi.waitFor(() => expect(sentEvents()).toHaveLength(1));
    expect(JSON.stringify(sentEvents())).not.toContain('typed text');
    expect(sentEvents()[0].exception.values[0].value).toBe('Not an Error: object');
  });

  it('skips failures that are not bugs', async () => {
    const send = createSentryReporter(DSN);
    for (const code of ['unavailable', 'auth/popup-closed-by-user', 'auth/wrong-password']) {
      await send(Object.assign(new Error(code), { code }), { source: 'test' });
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sentEvents()).toEqual([]);
  });
});
