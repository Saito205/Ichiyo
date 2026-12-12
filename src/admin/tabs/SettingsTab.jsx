import { useEffect, useState } from 'react'
import { formatPrice, normalizeShipping, shippingFee } from '../../shared/price.js'
import { normalizeTheme, validateTheme } from '../../shared/theme.js'
import { checkUrl } from '../../shared/url.js'
import AdminIcon from '../components/AdminIcon.jsx'
import { ImageField } from '../components/ImageField.jsx'
import useDraft from '../hooks/useDraft.js'
import NotifyEmailForm from './NotifyEmailForm.jsx'
import ThemeEditor from './ThemeEditor.jsx'

const contactFields = [
  ['email', 'Email'],
  ['phone', 'Điện thoại'],
  ['zalo', 'Zalo (link)'],
  ['facebook', 'Facebook (link)'],
  ['instagram', 'Instagram (link)'],
  ['tiktok', 'TikTok (link)'],
  ['address', 'Địa chỉ'],
]

// "15.000" / "15000" -> 15000; "2,5" -> 2.5. Sai thì báo lỗi kèm tên ô.
function readMoney(value, label) {
  const text = String(value ?? '').trim()
  if (!/^\d+$|^\d{1,3}([.,]\d{3})+$/.test(text)) throw new Error(`${label}: nhập số tiền, ví dụ 15000.`)
  return Number(text.replace(/[.,]/g, ''))
}
function readKg(value) {
  const n = Number(String(value ?? '').trim().replace(',', '.'))
  if (!Number.isFinite(n) || n < 0.1 || n > 1000) throw new Error('Cân nặng: nhập số kg từ 0,1 trở lên.')
  return n
}
function readShipping(raw) {
  return {
    baseFee: readMoney(raw.baseFee, 'Phí ship cơ bản'),
    baseKg: readKg(raw.baseKg),
    extraFee: readMoney(raw.extraFee, 'Phí mỗi kg thêm'),
  }
}

// Vài mức ví dụ để tiệm kiểm tra lại trước khi lưu.
function ShippingExamples({ shipping }) {
  let rules
  try {
    rules = readShipping(shipping)
  } catch {
    return null
  }
  return (
    <ul className="qt-ship-examples" aria-label="Ví dụ phí ship">
      {[0, 1, 2, 3].map((more) => {
        const kg = rules.baseKg + more
        return (
          <li key={more}>
            <span>{more === 0 ? `Tới ${kg.toLocaleString('vi-VN')} kg` : `${kg.toLocaleString('vi-VN')} kg`}</span>
            <strong>{formatPrice(shippingFee(kg, rules)) || 'Miễn phí'}</strong>
          </li>
        )
      })}
    </ul>
  )
}

// Một mục trong Cài đặt: chỉ hiện tên, bấm mới mở. Nội dung vẫn được giữ khi đóng để không mất phần đang sửa dở.
function Section({ id, icon, title, hint, open, onToggle, children }) {
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  return (
    <section className={`qt-card qt-set ${open ? 'open' : ''}`}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={`set-${id}`} onClick={() => onToggle(id)}>
          <span className="qt-set-icon"><AdminIcon name={icon} size={20} /></span>
          <span className="qt-set-text">
            <span>{title}</span>
            <small>{hint}</small>
          </span>
          <span className="qt-set-chevron"><AdminIcon name="right" /></span>
        </button>
      </h2>
      <div id={`set-${id}`} className="qt-set-body" hidden={!open}>
        {opened && children}
      </div>
    </section>
  )
}

export default function SettingsTab({ site, onSave, onNotify, onDirtyChange }) {
  const [open, setOpen] = useState('')
  const [siteDirty, setSiteDirty] = useState(false)
  const [emailDirty, setEmailDirty] = useState(false)
  const onError = (message) => onNotify(message, 'error')
  const { draft, setDraft, busy, save, field } = useDraft(
    () => ({
      ...site,
      contact: { ...site.contact },
      theme: normalizeTheme(site.theme),
      shipping: normalizeShipping(site.shipping),
    }),
    { onDirtyChange: setSiteDirty, onError }, // lỗi hiện dạng thông báo nổi
  )

  useEffect(() => {
    onDirtyChange?.(siteDirty || emailDirty)
    return () => onDirtyChange?.(false)
  }, [siteDirty, emailDirty, onDirtyChange])

  const image = (key) => ({
    value: draft[key] ?? '',
    onChange: (v) => setDraft((f) => ({ ...f, [key]: v })),
    onError,
  })
  const nested = (group) => (key) => ({
    value: draft[group]?.[key] ?? '',
    onChange: (e) => setDraft((f) => ({ ...f, [group]: { ...f[group], [key]: e.target.value } })),
  })
  const contact = nested('contact')
  const shipping = nested('shipping')

  const submit = (e) => {
    e.preventDefault()
    save(async () => {
      if (!String(draft.name || '').trim()) throw new Error('Hãy nhập tên thương hiệu (mục Thông tin tiệm).')
      const contact = { ...draft.contact }
      for (const [key, label] of contactFields.slice(2, 6)) contact[key] = checkUrl(contact[key], label)
      const next = { ...draft, contact, theme: validateTheme(draft.theme), shipping: readShipping(draft.shipping) }
      await onSave(next)
      return next
    })
  }

  const section = (id) => ({ id, open: open === id, onToggle: () => setOpen((now) => (now === id ? '' : id)) })
  const siteForm = (children) => (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={busy} className="admin-fieldset">
        {children}
        <div className="qt-actions">
          <button type="submit" className="qt-btn">{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button>
        </div>
      </fieldset>
    </form>
  )

  return (
    <div className="qt-set-list">
      <Section {...section('shop')} icon="tag" title="Thông tin tiệm" hint="Logo, tên, khẩu hiệu, chữ cuối trang">
        {siteForm(
          <>
            <ImageField label="Logo (nên dùng ảnh nền trong suốt: PNG, WebP hoặc SVG)" {...image('logo')} />
            <div className="qt-row">
              <label className="qt-field">
                <span className="qt-label">Tên thương hiệu</span>
                <input className="qt-input" {...field('name')} />
              </label>
              <label className="qt-field">
                <span className="qt-label">Khẩu hiệu</span>
                <input className="qt-input" {...field('tagline')} />
              </label>
            </div>
            <label className="qt-field">
              <span className="qt-label">Chữ cuối trang</span>
              <input className="qt-input" {...field('footer')} />
            </label>
          </>,
        )}
      </Section>

      <Section {...section('home')} icon="home" title="Trang chủ" hint="Tiêu đề, mô tả, ảnh bìa, phần giới thiệu">
        {siteForm(
          <>
            <label className="qt-field">
              <span className="qt-label">Tiêu đề trang chủ</span>
              <input className="qt-input" {...field('heroTitle')} />
            </label>
            <label className="qt-field">
              <span className="qt-label">Mô tả trang chủ</span>
              <textarea className="qt-input" rows={3} {...field('heroText')} />
            </label>
            <ImageField label="Ảnh trang chủ" {...image('heroImage')} />
            <label className="qt-field">
              <span className="qt-label">Tiêu đề giới thiệu thêm trên Trang chủ</span>
              <input className="qt-input" {...field('aboutTitle')} />
            </label>
            <label className="qt-field">
              <span className="qt-label">Nội dung giới thiệu thêm</span>
              <textarea className="qt-input" rows={4} {...field('aboutText')} />
            </label>
          </>,
        )}
      </Section>

      <Section {...section('shipping')} icon="box" title="Phí ship" hint="Phí cơ bản và phí mỗi kg thêm">
        {siteForm(
          <>
            <div className="qt-row qt-row-3">
              <label className="qt-field">
                <span className="qt-label">Phí cơ bản (₫)</span>
                <input className="qt-input" inputMode="numeric" {...shipping('baseFee')} />
              </label>
              <label className="qt-field">
                <span className="qt-label">Áp dụng tới (kg)</span>
                <input className="qt-input" inputMode="decimal" {...shipping('baseKg')} />
              </label>
              <label className="qt-field">
                <span className="qt-label">Mỗi kg thêm (₫)</span>
                <input className="qt-input" inputMode="numeric" {...shipping('extraFee')} />
              </label>
            </div>
            <ShippingExamples shipping={draft.shipping} />
            <p className="qt-hint">
              Phần lẻ được tính tròn lên 1 kg. Sản phẩm chưa nhập cân nặng được tính 1 kg mỗi món.
            </p>
          </>,
        )}
      </Section>

      <Section {...section('email')} icon="receipt" title="Email nhận đơn" hint="Nơi nhận thư khi có đơn mới">
        <NotifyEmailForm onNotify={onNotify} onDirtyChange={setEmailDirty} />
      </Section>

      <Section {...section('contact')} icon="users" title="Liên hệ" hint="Email, điện thoại, mạng xã hội, địa chỉ khách nhìn thấy">
        {siteForm(
          <div className="qt-row">
            {contactFields.map(([key, label]) => (
              <label className="qt-field" key={key}>
                <span className="qt-label">{label}</span>
                <input className="qt-input" {...contact(key)} />
              </label>
            ))}
          </div>,
        )}
      </Section>

      <Section {...section('theme')} icon="sliders" title="Màu sắc" hint="Bảng màu của website">
        {siteForm(
          <ThemeEditor
            value={draft.theme}
            siteName={draft.name}
            onChange={(theme) => setDraft((f) => ({ ...f, theme }))}
          />,
        )}
      </Section>
    </div>
  )
}
