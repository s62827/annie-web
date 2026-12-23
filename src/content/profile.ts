/**
 * 履歷上的個人資料。留空的欄位代表 Annie 還沒提供，
 * 居民會老實說不知道，不要在這裡填推測的內容。
 */
export const profile = {
  /** 例：{ school: '○○大學', degree: '○○學系 學士', period: '2018 – 2022' } */
  education: [{ school: '致理科技大學', degree: '', period: '就讀中' }] as { school: string; degree: string; period: string }[],
  /** 目前專案以外的工作經歷 */
  experience: [{ company: '', title: '', period: '目前實習中', body: '' }] as { company: string; title: string; period: string; body: string }[],
  /** 照片放在 public/photos/，這裡寫檔名。留空時畫框裡是剪影 */
  photos: {
    /** 燈塔牆上的畫像，直式照片最適合 */
    portrait: '',
    /** 壁爐上的小相框，最多三張 */
    mantel: [] as string[],
  },
  /** 興趣、個性、想讓人記得的小事 */
  aboutMe: [] as string[],
}

export const pending = '這題我還不知道，Annie 還沒告訴我。'
