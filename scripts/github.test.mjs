import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { clean, fetchGitHub, readmeIntro, shorten, toProject, wanted } from './lib/github.mjs'
import { load } from './lib/load.mjs'

const sample = JSON.parse(await readFile(new URL('./fixtures/github-octocat.json', import.meta.url), 'utf8'))
const spoon = sample.repos.find((r) => r.name === 'Spoon-Knife')
const like = (changes) => ({ ...spoon, ...changes })

/** 用錄下來的資料回應，並記住每一次請求 */
function server({ repos = sample.repos, languages = sample.languages, readmes = sample.readmes, status, headers } = {}) {
  const calls = []
  const fetch = async (url, init) => {
    calls.push({ url, headers: init.headers })
    if (status) return new Response('{}', { status, headers })
    const [, name, kind] = /\/repos\/[^/]+\/([^/]+)\/(\w+)$/.exec(url) ?? []
    if (kind === 'languages') return Response.json(languages[name] ?? {})
    if (kind === 'readme') return readmes[name] == null ? new Response('{}', { status: 404 }) : new Response(readmes[name])
    return Response.json(repos)
  }
  return { fetch, calls }
}

test('錄下的帳號：排除 fork 和沒有說明的，依建立時間排序', async () => {
  const { projects, noDescription } = await fetchGitHub({ user: 'octocat', ...server() })
  assert.deepEqual(projects.map((p) => p.slug), ['hello-world', 'spoon-knife', 'git-consortium', 'hello-worid'])
  assert.deepEqual(noDescription, ['octocat.github.io', 'test-repo1'])
  const p = projects[1]
  assert.equal(p.title, 'Spoon-Knife')
  assert.equal(p.summary, 'This repo is for demonstration purposes only. This repository is meant to provide an example for forking a repository on GitHub.')
  assert.equal(p.period, '2011/01 – 2024/08')
  assert.deepEqual(p.stack, ['HTML', 'CSS'])
  assert.equal(p.repo, 'https://github.com/octocat/Spoon-Knife')
  assert.equal(p.language, 'HTML')
  assert.equal('demo' in p, false)
  assert.deepEqual([p.role, p.scale, p.work, p.challenges], ['', [], [], []])
})

test('哪些 repository 會列出', () => {
  assert.ok(wanted(spoon))
  for (const no of [{ private: true }, { visibility: 'internal' }, { fork: true }, { archived: true }, { disabled: true }, { description: null }, { description: ' 🎉 ' }, { topics: ['hidden'] }])
    assert.equal(wanted(like(no)), false, JSON.stringify(no))
  const site = { siteRepos: ['annie-web'], siteUrl: 'https://example.com' }
  assert.equal(wanted(like({ name: 'Annie-Web' }), site), false)
  assert.equal(wanted(like({ homepage: 'https://example.com' }), site), false)
  assert.ok(wanted(like({ name: 'annie-web', topics: ['show'] }), site))
  assert.equal(wanted(like({ name: 'annie-web', topics: ['show', 'hidden'] }), site), false)
})

test('空的 repository 不列出，剛建立還沒算出大小的會列出', async () => {
  const repos = [like({ name: 'empty', size: 0 }), like({ name: 'fresh', size: 0 })]
  const { projects } = await fetchGitHub({ user: 'octocat', ...server({ repos, languages: { fresh: { Python: 10 } }, readmes: {} }) })
  assert.deepEqual(projects.map((p) => p.slug), ['fresh'])
})

test('標題、簡介和斷行', () => {
  const of = (description, readme, more) => toProject(like({ name: 'my-repo', description, ...more }), {}, readme)
  assert.deepEqual([of('記帳機器人：傳訊息就能記帳').title, of('記帳機器人：傳訊息就能記帳').summary], ['記帳機器人', '傳訊息就能記帳'])
  assert.equal(of('LINE Bot - track daily expenses').title, 'LINE Bot')
  assert.equal(of('see https://example.com').title, 'see https://example.com')
  assert.equal(of('記帳機器人').summary, '記帳機器人')
  assert.equal(of('記帳機器人', '# 標題\n\n這個機器人可以在聊天室裡記帳。').summary, '這個機器人可以在聊天室裡記帳。')
  assert.equal(of('記帳：傳訊息記帳', '用 Python 寫成，資料存在 PostgreSQL。').summary, '傳訊息記帳。用 Python 寫成，資料存在 PostgreSQL。')
  assert.equal(of('A long English description that does not fit in a title at all').title, 'my-repo')
  assert.deepEqual(of('醫事類國家考試 AI 題庫平台').titleLines, ['醫事類國家考試', 'AI 題庫平台'])
})

test('期間、技術、網址和 slug', () => {
  assert.equal(toProject(like({ created_at: '2026-10-05T00:00:00Z', pushed_at: '2026-12-01T00:00:00Z' })).period, '2026/10 – 2026/12')
  assert.equal(toProject(like({ created_at: '2026-10-31T17:00:00Z', pushed_at: '2026-11-02T00:00:00Z' })).period, '2026/11', '用台北時間')
  assert.equal(toProject(like({ created_at: '2026-10-05T00:00:00Z', pushed_at: '2020-01-01T00:00:00Z' })).period, '2026/10')
  assert.deepEqual(toProject(like({ topics: ['fastapi', 'python', 'show', 'my-topic'] }), { Shell: 1, Python: 900, HTML: 99 }).stack, ['Python', 'HTML', 'FastAPI', 'my-topic'])
  for (const [home, demo] of [['https://a.example/x', 'https://a.example/x'], ['a.example', 'https://a.example/'], ['javascript:alert(1)', undefined], ['https://u:p@a.example', undefined], ['', undefined], ['nothing', undefined]])
    assert.equal(toProject(like({ homepage: home })).demo, demo, home)
  assert.equal(toProject(like({ name: '.My_Repo..v2-' })).slug, 'my-repo-v2')
  assert.equal(toProject(like({ name: '___', id: 7 })).slug, 'repo-7')
})

test('README 只留下第一段純文字', () => {
  assert.equal(readmeIntro(sample.readmes['Spoon-Knife']), 'This repository is meant to provide an example for forking a repository on GitHub.')
  const intro = '這是一個**記帳**工具，可以用 [LINE](https://line.me) 操作。'
  const plain = '這是一個記帳工具，可以用 LINE 操作。'
  for (const before of ['# 標題\n\n', '標題\n====\n\n', '---\ntitle: x\n---\n\n', '[![badge](https://a.b/c.svg)](https://a.b)\n![img](x.png)\n\n', '<p align="center">\n<img src="x" onerror="alert(1)">\n</p>\n\n', '<!-- 註解\n\n註解 -->\n', '```js\nconst secret = "not prose at all"\n```\n\n', '- 清單第一項很長很長\n- 第二項\n\n', '| a | b |\n| - | - |\n| 很長的內容 | 很長的內容 |\n\n', '<script>\n\nalert("a long enough line")\n\n</script>\n\n', '## 目錄\n\n', 'This template provides a minimal setup to get React working in Vite.\n\n'])
    assert.equal(readmeIntro(before + intro), plain, before)
  assert.equal(readmeIntro('> 引用的介紹文字也可以當作簡介\n> 第二行'), '引用的介紹文字也可以當作簡介第二行')
  assert.equal(readmeIntro('# 只有標題'), '')
  assert.equal(readmeIntro(null), '')
})

test('不可信的文字不會留下 HTML、控制字元或方向字元', () => {
  for (const s of ['<<b>script>alert(1)</<b>script>', '&lt;script&gt;alert(1)&lt;/script&gt; 很長的一段文字內容', '<img src=x onerror=alert(1)//', 'a\u202eb\u0000c\u200bd'])
    for (const out of [clean(s), readmeIntro(`${s} 後面還有足夠長的說明文字`), toProject(like({ description: s })).summary]) assert.doesNotMatch(out, /[<>\u0000-\u001f\u200b-\u200f\u202a-\u202e]/, s)
  assert.equal(clean('🚀 快速 :rocket: 工具 ©'), '快速 工具 ©')
  assert.ok(toProject(like({ description: '長'.repeat(2000) }), {}, '字'.repeat(5000)).summary.length <= 400)
  assert.equal(shorten('第一句很長很長。第二句也很長很長', 12), '第一句很長很長。')
  const started = performance.now()
  for (const s of ['<!--'.repeat(20000), '```\n'.repeat(20000), '['.repeat(50000), '<p'.repeat(50000), '*a '.repeat(50000), '<script>'.repeat(10000), '&lt;'.repeat(40000)]) readmeIntro(s)
  assert.ok(performance.now() - started < 5000, `${performance.now() - started} ms`)
})

test('失敗時分清楚：等一下就好，還是設定錯誤', async () => {
  const run = (o, more) => fetchGitHub({ user: 'octocat', ...server(o), ...more }).then(() => null, (e) => e)
  const limit = await run({ status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798013181' } })
  assert.equal(limit.unreachable, true)
  assert.match(limit.message, /次數用完/)
  for (const status of [429, 500, 503]) assert.equal((await run({ status })).unreachable, true)
  assert.equal((await run({}, { fetch: async () => { throw new TypeError('fetch failed') } })).unreachable, true)
  assert.equal((await run({ status: 404 })).unreachable, false)
  const token = 'ghp_exampleTokenForTests'
  const denied = await run({ status: 401 }, { token })
  assert.equal(denied.unreachable, false)
  assert.ok(!denied.message.includes(token))
  assert.equal((await run({}, { user: 'https://github.com/x' })).unreachable, false)
})

test('token 只送到 GitHub API，沒有 token 就不送', async () => {
  for (const token of [undefined, 'ghp_exampleTokenForTests']) {
    const s = server()
    await fetchGitHub({ user: 'octocat', token, ...s })
    assert.ok(s.calls.length > 1 && s.calls.every((c) => c.url.startsWith('https://api.github.com/') && c.headers.Authorization === (token && `Bearer ${token}`)))
  }
})

test('合併：Neon、本機、GitHub', async () => {
  const { mergeProjects } = await load('src/data/merge.ts')
  const own = (slug, more) => ({ ...toProject(like({ name: slug })), repo: undefined, language: undefined, ...more })
  const hub = ['a', 'b', 'c'].map((name) => toProject(like({ name, html_url: `https://github.com/octocat/${name}`, language: 'Python' })))
  const list = (...args) => mergeProjects(...args).map((p) => `${p.source}:${p.slug}`)
  assert.deepEqual(list([], [own('x')], hub), ['local:x', 'github:a', 'github:b', 'github:c'])
  assert.deepEqual(list([own('y')], [own('x')], hub), ['db:y', 'github:a', 'github:b', 'github:c'])
  assert.deepEqual(list([own('y', { repo: 'https://github.com/Octocat/B.git' })], [], hub), ['db:y', 'github:a', 'github:c'])
  assert.equal(mergeProjects([own('y', { repo: 'https://github.com/octocat/b/' })], [], hub)[0].language, 'Python')
  assert.deepEqual(list([own('a')], [], hub), ['db:a', 'github:gh-a', 'github:b', 'github:c'])
  assert.deepEqual(list([], [own('a'), own('gh-a')], [hub[0], hub[0]]), ['local:a', 'local:gh-a', 'github:gh-a-2', 'github:gh-a-3'])
})

test('說明和 README 寫同一件事時，摘要不重複', () => {
  const repo = { name: 'demo', description: 'AI 試妝：用鏡頭即時試擦口紅、眼影', created_at: '2026-07-01T00:00:00Z', pushed_at: '2026-12-01T00:00:00Z', html_url: 'https://github.com/x/demo', topics: [] }
  const { summary } = toProject(repo, {}, '# 試妝\n\n用電腦或手機的鏡頭，即時試擦口紅、眼影和底妝。')
  assert.equal(summary, '用電腦或手機的鏡頭，即時試擦口紅、眼影和底妝。')
})
