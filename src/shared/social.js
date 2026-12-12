// Link Zalo / Facebook của khách (trang Tài khoản). Luôn lưu dạng https:// đầy đủ của đúng trang đó,
// để trang quản trị bấm vào an toàn. Database kiểm tra lại lần nữa (supabase/social-links.sql).
const parse = (text) => {
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
}

function zaloLink(text) {
  const digits = text.replace(/[\s.-]/g, '').replace(/^\+?84(?=\d{9}$)/, '0')
  if (/^0\d{9,10}$/.test(digits)) return `https://zalo.me/${digits}`
  const url = parse(text)
  const path = url?.pathname.replace(/\/+$/, '') || ''
  if (url?.hostname.replace(/^www\./, '') === 'zalo.me' && /^\/[\w./-]{3,80}$/.test(path)) return `https://zalo.me${path}`
  throw new Error('Hãy nhập số điện thoại Zalo hoặc link dạng zalo.me/…')
}

function facebookLink(text) {
  const url = parse(text)
  const host = url?.hostname.replace(/^(www|m|web|mobile)\./, '')
  const path = url?.pathname.replace(/\/+$/, '') || ''
  if (['facebook.com', 'fb.com'].includes(host) && /^\/[\w.%/-]{2,150}$/.test(path)) {
    const id = url.searchParams.get('id') // profile.php?id=…
    return `https://www.facebook.com${path}${id && /^\d+$/.test(id) ? `?id=${id}` : ''}`
  }
  throw new Error('Link Facebook chưa đúng (ví dụ: facebook.com/ten.cua.ban).')
}

export const SOCIALS = {
  zalo: {
    label: 'Zalo',
    letter: 'Z',
    field: 'Số hoặc link Zalo của bạn',
    placeholder: '0912 345 678',
    help: 'Nhập số điện thoại dùng Zalo, hoặc dán link zalo.me của bạn.',
    clean: zaloLink,
  },
  facebook: {
    label: 'Facebook',
    letter: 'f',
    field: 'Link Facebook của bạn',
    placeholder: 'facebook.com/ten.cua.ban',
    help: 'Mở trang cá nhân Facebook, sao chép link rồi dán vào đây.',
    clean: facebookLink,
  },
}

// "https://www.facebook.com/abc" -> "facebook.com/abc"
export const shortLink = (url) => String(url || '').replace(/^https:\/\/(www\.)?/, '')
