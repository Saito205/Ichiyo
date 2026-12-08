import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './store/styles/index.css'
import Root from './Root.jsx'
import { watchForNewBuild } from './shared/freshBuild.js'

watchForNewBuild()

// Chống clickjacking: GitHub Pages không cho đặt header X-Frame-Options / frame-ancestors,
// nên web tự từ chối hiển thị khi bị trang khác nhúng vào iframe (dễ lừa bấm nút ở trang quản trị).
function isFramed() {
  try {
    return window.top !== window.self
  } catch {
    return true
  }
}
const framed = isFramed()
const root = document.getElementById('root')
if (framed && import.meta.env.PROD) {
  root.innerHTML = '<p style="font:16px sans-serif;padding:24px">Trang này không hiển thị trong khung nhúng. <a target="_top" rel="noopener" href="' + location.href.replace(/"/g, '%22') + '">Mở trực tiếp</a></p>'
} else {
  createRoot(root).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
}
