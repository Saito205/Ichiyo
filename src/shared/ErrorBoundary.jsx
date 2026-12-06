import { Component } from 'react'

// Bắt lỗi khi hiển thị để không bao giờ ra trang trống.
// Lỗi hay gặp nhất: web vừa cập nhật trong lúc tab đang mở, file code cũ không còn trên máy chủ
// => tự tải lại trang 1 lần để lấy bản mới.
const RELOAD_KEY = 'ichiyo-reloaded-at'
const isChunkError = (error) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch|ChunkLoadError|error loading/i.test(
    String(error?.message || error),
  )

export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    if (!isChunkError(error)) return
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0
      if (Date.now() - last < 30000) return // vừa tải lại mà vẫn lỗi: thôi, hiện thông báo
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
    } catch {
      return
    }
    window.location.reload()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div role="alert" style={{ maxWidth: 520, margin: '12vh auto', padding: 28, borderRadius: 20, background: '#fff', color: '#1f2a24', fontFamily: 'system-ui, sans-serif', boxShadow: '0 20px 50px -20px rgba(0,0,0,.35)', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.4rem', marginBottom: 10 }}>Trang gặp lỗi khi hiển thị</h1>
        <p style={{ color: '#587064', marginBottom: 16 }}>
          {isChunkError(error)
            ? 'Website vừa được cập nhật. Bấm tải lại để dùng bản mới nhất.'
            : 'Bạn thử tải lại trang. Nếu vẫn lỗi, gửi dòng bên dưới cho người làm web nhé.'}
        </p>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.8rem', background: '#f3f5f4', padding: 12, borderRadius: 10, textAlign: 'left' }}>
          {String(error?.message || error)}
        </pre>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ marginTop: 16, padding: '12px 26px', border: 0, borderRadius: 999, background: '#15804f', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
        >
          Tải lại trang
        </button>
      </div>
    )
  }
}
