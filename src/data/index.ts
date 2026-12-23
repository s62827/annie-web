/**
 * 網站內容的唯一入口。資料庫有的內容優先，沒有的用 src/content 的本機內容。
 * content.json 由 scripts/pull-content.mjs 在建置前產生，不要手動修改。
 * 居民的對話在 ./residents，分開放是為了避免循環引用。
 */
import { pending, profile as localProfile } from '../content/profile'
import { projects as localProjects, reservedSlots, type Project } from '../content/projects'
import { postIdeas, site as localSite } from '../content/site'
import { github, posts as pulledPosts, profile as pulledProfile, projects as pulledProjects } from './content.json'
import { mergeProjects } from './merge'

export type { Project }
export { pending, postIdeas, reservedSlots }

/** 文章清單，新的在前。內文只在靜態頁使用，不會進到星球的程式 */
export type Post = {
  slug: string
  title: string
  summary: string
  /** ISO 8601，UTC */
  publishedAt: string
  updatedAt: string
}

type PulledProfile = typeof localProfile & { about: string; contacts: typeof localSite.contacts }

const db = pulledProfile as unknown as PulledProfile | null
const pick = <T>(fromDb: T[] | undefined, local: T[]) => (fromDb?.length ? fromDb : local)

/**
 * 資料庫有已發布的專案時，以資料庫取代本機清單，在 Neon 下架的專案才會真的消失。
 * GitHub 的公開專案接在後面，依建立時間排序，所以新專案一定在最後。
 */
export const projects: Project[] = mergeProjects(
  pulledProjects as unknown as Project[], localProjects, github.projects as unknown as Project[],
)

export const posts = pulledPosts as unknown as Post[]

export const profile: typeof localProfile = {
  education: pick(db?.education, localProfile.education),
  experience: pick(db?.experience, localProfile.experience),
  aboutMe: pick(db?.aboutMe, localProfile.aboutMe),
  photos: localProfile.photos,
}

export const site: typeof localSite = {
  ...localSite,
  about: db?.about || localSite.about,
  contacts: pick(db?.contacts, localSite.contacts),
}

export const projectUrl = (slug: string) => `/projects/${slug}/`
export const postUrl = (slug: string) => `/blog/${slug}/`
