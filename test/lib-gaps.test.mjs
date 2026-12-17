// Focused tests for branches that the other test files do not reach.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchActivity, fetchReleases, ACTIVITY_PAGES, RELEASES_PER_PROJECT,
} from '../scripts/lib/discover.mjs';
import { topTopics, languages, sizedAvatar, render404Sites } from '../scripts/lib/render-html.mjs';
import { pngChunks } from '../scripts/lib/render-og.mjs';

const human = (date) => ({ author: { login: 'xSAVIKx', type: 'User' }, commit: { committer: { date } } });
const bot = (date) => ({ author: { login: 'dependabot[bot]', type: 'Bot' }, commit: { committer: { date } } });
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const project = { name: 'p', pushedAt: '2020-01-01T00:00:00Z' };
const now = new Date('2026-09-11T00:00:00Z');

test('fetchActivity stops after ACTIVITY_PAGES full pages, and the count is a floor', async () => {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(String(url));
    return ok(Array.from({ length: 100 }, () => human('2026-09-01T00:00:00Z')));
  };
  const out = await fetchActivity(fetchFn, null, project, now);
  assert.equal(urls.length, ACTIVITY_PAGES);
  assert.ok(urls.every((u) => u.includes('since=')));
  assert.match(urls.at(-1), new RegExp(`page=${ACTIVITY_PAGES}$`));
  assert.deepEqual(out, { commits90: 100 * ACTIVITY_PAGES, updatedAt: '2026-09-01T00:00:00Z' });
});

test('fetchActivity looks at older commits when the recent ones are all from bots', async () => {
  const urls = [];
  const fetchFn = async (url) => {
    urls.push(String(url));
    if (String(url).includes('since=')) return ok([bot('2026-09-10T00:00:00Z')]);
    // The committer date is absent here, so the author date is the answer.
    return ok([bot('2026-05-02T00:00:00Z'), { author: { login: 'x', type: 'User' }, commit: { author: { date: '2026-04-01T00:00:00Z' } } }]);
  };
  const out = await fetchActivity(fetchFn, null, project, now);
  assert.equal(urls.length, 2);
  assert.match(urls[1], /per_page=30$/);
  assert.deepEqual(out, { commits90: 0, updatedAt: '2026-04-01T00:00:00Z' });
});

test('fetchActivity uses pushedAt when no commit is from a human', async () => {
  const out = await fetchActivity(async () => ok([bot('2026-09-10T00:00:00Z')]), null, project, now);
  assert.deepEqual(out, { commits90: 0, updatedAt: project.pushedAt });
});

test('fetchActivity fails loud on an API error other than 409', async () => {
  await assert.rejects(() => fetchActivity(async () => ({ ok: false, status: 502 }), null, project, now),
    /commits API failed for p: 502/);
});

test('fetchReleases keeps the newest published releases, newest first, with fallbacks for name and body', async () => {
  const rel = (tag, date, extra = {}) => ({
    tag_name: tag, name: tag, html_url: `https://github.com/x/p/releases/tag/${tag}`,
    published_at: date, body: `b ${tag}`, draft: false, prerelease: false, ...extra,
  });
  const body = [
    rel('v1', '2026-01-01T00:00:00Z'),
    rel('v7', '2026-07-01T00:00:00Z', { name: '', body: null }),
    rel('v3', '2026-03-01T00:00:00Z'),
    rel('v2', '2026-02-01T00:00:00Z'),
    rel('v6', '2026-06-01T00:00:00Z'),
    rel('v5', '2026-05-01T00:00:00Z'),
    rel('v4', '2026-04-01T00:00:00Z'),
    rel('v8', null),
  ];
  const out = await fetchReleases(async () => ok(body), null, project);
  assert.equal(out.length, RELEASES_PER_PROJECT);
  assert.deepEqual(out.map((r) => r.tag), ['v7', 'v6', 'v5', 'v4', 'v3']);
  assert.deepEqual(out[0], {
    project: 'p', tag: 'v7', name: 'v7', url: 'https://github.com/x/p/releases/tag/v7',
    publishedAt: '2026-07-01T00:00:00Z', body: '',
  });
});

test('topTopics orders by count, then by name, and applies the limit', () => {
  const projects = [{ topics: ['b', 'a', 'c'] }, { topics: ['c', 'b'] }, { topics: ['c'] }];
  assert.deepEqual(topTopics(projects), ['c', 'b', 'a']);
  assert.deepEqual(topTopics(projects, 2), ['c', 'b']);
  assert.deepEqual(topTopics([]), []);
});

test('languages orders by count, then by name, and skips a project without a language', () => {
  const projects = [{ language: 'Go' }, { language: null }, { language: 'Java' }, { language: 'Java' }, { language: 'C' }];
  assert.deepEqual(languages(projects), ['Java', 'C', 'Go']);
});

test('sizedAvatar sets the size and keeps the other parameters; a bad URL stays as it is', () => {
  assert.equal(sizedAvatar('https://avatars.githubusercontent.com/u/1?v=4', 96),
    'https://avatars.githubusercontent.com/u/1?v=4&s=96');
  assert.equal(sizedAvatar('https://a.test/u/1?s=460', 64), 'https://a.test/u/1?s=64');
  assert.equal(sizedAvatar('not a url', 64), 'not a url');
});

test('render404Sites links the path of each site and escapes the name', () => {
  const html = render404Sites([
    { name: 'a&b', url: 'https://xsavikx.github.io/a&b/' },
    { name: 'c', url: 'https://xsavikx.github.io/c/' },
  ]);
  assert.equal(html, '<li><a href="/a&amp;b/" data-name="a&amp;b">a&amp;b</a></li>\n    '
    + '<li><a href="/c/" data-name="c">c</a></li>');
  assert.equal(render404Sites([]), '');
});

test('pngChunks refuses a file without the PNG signature', () => {
  assert.throws(() => pngChunks(Buffer.from('GIF89a-not-a-png')), /Not a PNG file/);
});

test('pngChunks reads the type and the data of each chunk', () => {
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    return out; // The CRC stays zero: pngChunks does not read it.
  };
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', Buffer.from([0, 0, 0, 2, 0, 0, 0, 3])),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  const chunks = pngChunks(png);
  assert.deepEqual(chunks.map((c) => c.type), ['IHDR', 'IEND']);
  assert.equal(chunks[0].data.readUInt32BE(4), 3);
  assert.equal(chunks[1].data.length, 0);
});
