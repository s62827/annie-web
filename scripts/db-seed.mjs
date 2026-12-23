// 把 src/content 目前的內容放進資料庫。
// 預設只補上資料庫裡還沒有的內容，不會蓋掉在 Neon 改過的資料。
// 加上 --overwrite 才會用本機內容覆蓋：npm run db:seed -- --overwrite
import { asOwner } from './lib/db.mjs'
import { load } from './lib/load.mjs'

const overwrite = process.argv.includes('--overwrite')
const [{ projects }, { profile }, { site }] = await Promise.all(
  ['src/content/projects.ts', 'src/content/profile.ts', 'src/content/site.ts'].map(load),
)

await asOwner(async (sql) => {
  const count = { 新增: 0, 覆蓋: 0, 保留: 0 }
  const tally = (rows) => count[rows.length ? (rows[0].inserted ? '新增' : '覆蓋') : '保留']++

  await sql.begin(async (tx) => {
    for (const [i, p] of projects.entries()) {
      tally(await tx`
        insert into public.projects as t
          (slug, status, sort_order, title, title_lines, summary, role, period, stack, scale, work, challenges, repo, demo)
        values
          (${p.slug}, 'published', ${(i + 1) * 10}, ${p.title}, ${p.titleLines}, ${p.summary}, ${p.role}, ${p.period},
           ${p.stack}, ${tx.json(p.scale)}, ${tx.json(p.work)}, ${tx.json(p.challenges)}, ${p.repo ?? ''}, ${p.demo ?? ''})
        on conflict (slug) do update set
          title = excluded.title, title_lines = excluded.title_lines, summary = excluded.summary, role = excluded.role,
          period = excluded.period, stack = excluded.stack, scale = excluded.scale, work = excluded.work,
          challenges = excluded.challenges, repo = excluded.repo, demo = excluded.demo
        where ${overwrite}
        returning (xmax = 0) as inserted`)
    }
    tally(await tx`
      insert into public.profile (id, about, education, experience, about_me, contacts)
      values (1, ${site.about}, ${tx.json(profile.education)}, ${tx.json(profile.experience)}, ${profile.aboutMe}, ${tx.json(site.contacts)})
      on conflict (id) do update set
        about = excluded.about, education = excluded.education, experience = excluded.experience,
        about_me = excluded.about_me, contacts = excluded.contacts
      where ${overwrite}
      returning (xmax = 0) as inserted`)
  })
  console.log(`完成：${Object.entries(count).map(([k, n]) => `${k} ${n} 筆`).join('，')}。`)
  if (count.保留) console.log('資料庫已有的內容沒有變動。要用 src/content 覆蓋，執行 npm run db:seed -- --overwrite')
})
