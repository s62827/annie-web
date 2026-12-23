import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import App from './site/App'
import './base.css'

// 同步畫出第一次的內容，瀏覽器重新整理或返回時才找得到原本捲到的位置
flushSync(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>))
