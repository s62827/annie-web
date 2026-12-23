import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from './lib/load.mjs'

const { Markdown, safeUrl } = await load('src/pages/markdown.tsx')
const html = (source) => renderToStaticMarkup(createElement(Markdown, { source }))

test('HTML 會顯示成文字', () => {
  for (const s of ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '**<b onclick="x">**', '`<i>`', '```\n</code><script>\n```', '| <u> |\n| --- |\n| </table> |'])
    assert.doesNotMatch(html(s), /<(script|img|b|i|u)[\s>]|<\/table>.+<\/table>/s, s)
})

test('連結只接受 http、https、mailto 和站內路徑', () => {
  for (const s of ['https://a.b/c?d=e#f', 'http://a.b', 'mailto:hello@example.com', '/blog/', '#top']) assert.equal(safeUrl(s), s)
  for (const s of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///c:/', '//evil.example', '/\\evil.example', 'blob:https://a.b/1', 'nothing'])
    assert.equal(safeUrl(s), null, s)
  for (const s of ['[x](javascript:alert(1))', '![x](javascript:alert(1))', '[x](data:text/html,1)', '<javascript:alert(1)>']) assert.doesNotMatch(html(s), /href|src=/, s)
  assert.equal(html('[a "b](https://x.y/"onclick=)'), '<p><a href="https://x.y/&quot;onclick=">a &quot;b</a></p>')
})

test('外部圖片變成連結，站內圖片才顯示', () => {
  assert.equal(html('![圖](https://a.b/c.png)'), '<p><a href="https://a.b/c.png">圖</a></p>')
  assert.match(html('![圖](/images/c.png)'), /<img src="\/images\/c.png" alt="圖"/)
})

test('常用格式', () => {
  assert.equal(html('# 一\n### 三'), '<h2>一</h2><h3>三</h3>')
  assert.equal(html('**重點**，*斜* ~~刪~~ `a*b*`'), '<p><strong>重點</strong>，<em>斜</em> <del>刪</del> <code>a*b*</code></p>')
  assert.equal(html('snake_case_name 2 * 3 * 4'), '<p>snake_case_name 2 * 3 * 4</p>')
  assert.equal(html('中文\n換行 and\nEnglish'), '<p>中文換行 and English</p>')
  assert.equal(html('a  \nb'), '<p>a<br/><span>b</span></p>')
  assert.equal(html('- a\n  - b\n- c\n\n1. d\n2. e'), '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>d</li><li>e</li></ol>')
  assert.equal(html('> a\n> b\n\nc'), '<blockquote><p>a b</p></blockquote><p>c</p>')
  assert.equal(html('```sql\nselect 1;\n\n-- x\n```'), '<pre tabindex="0"><code>select 1;\n\n-- x</code></pre>')
  assert.equal(html('---'), '<hr/>')
  assert.match(html('| a | b |\n| - | - |\n| 1 | 2 |'), /<th scope="col">a<\/th>.*<td>2<\/td>/)
})

test('不完整或惡意的輸入不會卡住', () => {
  const started = performance.now()
  for (const s of ['```', '- ', '>', '|', '[', '**', '`'.repeat(5000), '['.repeat(5000), '*'.repeat(5000), '> '.repeat(500) + 'x', '- '.repeat(500) + 'x', '[a]('.repeat(3000), '_a '.repeat(5000)]) html(s)
  assert.ok(performance.now() - started < 5000)
})
