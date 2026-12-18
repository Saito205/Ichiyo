import { useState } from 'react'
import { categoryFor } from '../../shared/catalog.js'
import { DEFAULT_WEIGHT_KG, parseWeight } from '../../shared/price.js'
import { searchText } from '../../shared/text.js'
import { checkUrl } from '../../shared/url.js'
import useModalDialog from '../../shared/useModalDialog.js'
import AdminIcon from '../components/AdminIcon.jsx'
import { GalleryField, ImageField } from '../components/ImageField.jsx'

const newVariantId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const toPriceNumber = (value) => Number(String(value ?? '').replace(/[.,\s₫đ]/g, ''))

// Form giữ giá dạng chuỗi để dễ gõ; khi lưu mới chuyển thành số.
const toForm = (data, categories) => ({
  ...data,
  price: data.price ?? '',
  weight: data.weight ?? '',
  stock: data.stock ?? '',
  categoryId: categoryFor(data, categories)?.id || '',
  variants: (data.variants || []).map((v) => ({
    id: v.id || newVariantId(),
    label: v.label ?? '',
    price: v.price ?? '',
    weight: v.weight ?? '',
    stock: v.stock ?? '',
    soldOut: !!v.soldOut,
  })),
})

// Tồn kho: trống = không theo dõi số lượng; có nhập thì phải là số nguyên >= 0.
function cleanStock(value, name) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const n = Number(raw.replace(/[.,\s]/g, ''))
  if (!Number.isInteger(n) || n < 0 || n > 1000000) throw new Error(`Tồn kho ${name} chưa đúng: nhập số nguyên, ví dụ 0, 5, 120.`)
  return n
}

// Cân nặng (kg): trống = chưa nhập (tính 1 kg khi tính ship); có nhập thì phải là số > 0.
function cleanWeight(value, name) {
  const raw = String(value ?? '').trim()
  if (!raw) return undefined
  const kg = parseWeight(raw)
  if (!kg || kg > 1000) throw new Error(`Cân nặng ${name} chưa đúng: nhập số kg, ví dụ 0.2 hoặc 1,5.`)
  return kg
}

// Kiểm tra phân loại: bỏ dòng trống hoàn toàn, các dòng còn lại cần đủ tên và giá hợp lệ.
// Trả về danh sách đã làm sạch, hoặc ném lỗi để hiện cho người dùng.
function cleanVariants(variants) {
  const rows = variants
    .map((v) => ({
      id: v.id,
      label: String(v.label).trim(),
      price: String(v.price ?? '').trim(),
      weight: v.weight,
      stock: v.stock,
      soldOut: !!v.soldOut,
    }))
    .filter((v) => v.label || v.price)
  for (const v of rows) {
    if (!v.label) throw new Error('Hãy nhập tên cho tất cả phân loại.')
    if (!/^\d+$/.test(v.price.replace(/[.,\s₫đ]/g, '')) || toPriceNumber(v.price) <= 0)
      throw new Error(`Hãy nhập giá hợp lệ (số lớn hơn 0) cho phân loại "${v.label}".`)
  }
  const labels = rows.map((v) => searchText(v.label))
  if (new Set(labels).size !== labels.length) throw new Error('Tên các phân loại bị trùng nhau.')
  return rows.map((v) => {
    const weight = cleanWeight(v.weight, `của phân loại "${v.label}"`)
    const stock = cleanStock(v.stock, `của phân loại "${v.label}"`)
    return {
      id: v.id,
      label: v.label,
      price: toPriceNumber(v.price),
      ...(weight ? { weight } : {}),
      stock,
      soldOut: v.soldOut,
    }
  })
}

// Giá chung: số nếu chỉ gồm chữ số (cho phép dấu . , cách), còn lại giữ nguyên chữ (vd "Liên hệ").
function cleanPrice(value) {
  const raw = String(value ?? '').trim()
  return raw && /^\d+$/.test(raw.replace(/[.,\s]/g, '')) ? Number(raw.replace(/[.,\s]/g, '')) : raw
}

function VariantsEditor({ variants, productWeight, onChange }) {
  const setVariant = (id, patch) => onChange(variants.map((v) => (v.id === id ? { ...v, ...patch } : v)))
  return (
    <section className="admin-product-variants">
      <h3>Phân loại sản phẩm (không bắt buộc)</h3>
      {variants.length === 0 ? (
        <p className="qt-hint">
          Không phân loại: sản phẩm chỉ có 1 loại và 1 giá ở ô “Giá tiền”. Bấm “Thêm phân loại” nếu
          muốn bán nhiều loại với giá khác nhau (ví dụ: 1 cặp – 25000, 2 cặp – 50000).
        </p>
      ) : (
        <ul className="variant-rows">
          {variants.map((v, i) => (
            <li key={v.id} className="variant-row">
              <label className="qt-field">
                <span className="qt-label">Tên phân loại {i + 1}</span>
                <input
                  className="qt-input"
                  placeholder="Ví dụ: 1 cặp"
                  value={v.label}
                  onChange={(e) => setVariant(v.id, { label: e.target.value })}
                />
              </label>
              <label className="qt-field">
                <span className="qt-label">Giá (VNĐ)</span>
                <input
                  className="qt-input"
                  inputMode="numeric"
                  placeholder="Ví dụ: 25000"
                  value={v.price}
                  onChange={(e) => setVariant(v.id, { price: e.target.value })}
                />
              </label>
              <label className="qt-field">
                <span className="qt-label">Kg</span>
                <input
                  className="qt-input"
                  inputMode="decimal"
                  placeholder={`${DEFAULT_WEIGHT_KG}`}
                  title={`Để trống thì tính ${DEFAULT_WEIGHT_KG} kg`}
                  value={v.weight}
                  onChange={(e) => setVariant(v.id, { weight: e.target.value })}
                />
              </label>
              <label className="qt-field">
                <span className="qt-label">Tồn kho</span>
                <input
                  className="qt-input"
                  inputMode="numeric"
                  placeholder="∞"
                  title="Số món còn lại. Nhập 0 = hết hàng; để trống = không theo dõi"
                  value={v.stock}
                  onChange={(e) => setVariant(v.id, { stock: e.target.value })}
                />
              </label>
              <label className="qt-check variant-sold-out" title="Tạm ngừng bán riêng phân loại này">
                <input
                  type="checkbox"
                  checked={!!v.soldOut}
                  onChange={(e) => setVariant(v.id, { soldOut: e.target.checked })}
                />
                Hết hàng
              </label>
              <button
                type="button"
                className="qt-icon-btn variant-remove"
                aria-label={`Xóa phân loại ${v.label || i + 1}`}
                title="Xóa phân loại"
                onClick={() => onChange(variants.filter((x) => x.id !== v.id))}
              >
                <AdminIcon name="trash" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="qt-btn ghost"
        // Phân loại mới lấy sẵn cân nặng chung đã nhập (nếu có), sửa lại được.
        onClick={() =>
          onChange([...variants, { id: newVariantId(), label: '', price: '', weight: String(parseWeight(productWeight) || ''), stock: '', soldOut: false }])
        }
      >
        <AdminIcon name="plus" /> Thêm phân loại
      </button>
    </section>
  )
}

export default function ProductEditor({ product, categories, onSave, onDelete, onClose }) {
  const ref = useModalDialog()
  const [form, setForm] = useState(() => toForm(product.data, categories))
  const [initial] = useState(() => JSON.stringify(form))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = JSON.stringify(form) !== initial
  const category = categories.find((c) => c.id === form.categoryId)
  const variants = form.variants || []
  const isNew = product.slug === null

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const text = (key) => ({ value: form[key] ?? '', onChange: (e) => set(key)(e.target.value) })

  const tryClose = () => {
    if (busy) return
    if (dirty && !window.confirm('Bỏ các thay đổi chưa lưu?')) return
    ref.current.close()
  }

  // Chạy thao tác lưu / xóa; xong thì đóng hộp thoại, lỗi thì hiện ngay trong hộp thoại.
  const run = async (action) => {
    setBusy(true)
    try {
      await action()
      ref.current.close()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    if (!form.title.trim()) return setError('Hãy nhập tên sản phẩm.')
    let savedVariants, link, weight, stock
    try {
      link = checkUrl(form.link, 'Liên kết ngoài')
      weight = cleanWeight(form.weight, 'của sản phẩm')
      stock = cleanStock(form.stock, 'của sản phẩm')
      // Có phân loại thì cân nặng nằm ở từng phân loại; loại nào để trống mà trước đó có cân nặng chung thì giữ số đó.
      savedVariants = cleanVariants(variants).map((v) => (v.weight || !weight ? v : { ...v, weight }))
    } catch (err) {
      return setError(err.message)
    }
    setError('')
    run(() =>
      onSave(product.slug, {
        title: form.title.trim(),
        // Có phân loại thì giá chung là giá thấp nhất; giá thật nằm ở từng phân loại.
        price: savedVariants.length ? Math.min(...savedVariants.map((v) => v.price)) : cleanPrice(form.price),
        variants: savedVariants,
        weight: savedVariants.length ? '' : (weight ?? ''),
        // Có phân loại thì tồn kho nằm ở từng phân loại.
        stock: savedVariants.length ? '' : stock,
        categoryId: category?.id || '',
        category: category?.name || '',
        summary: (form.summary || '').trim(),
        description: (form.description || '').trim(),
        cover: form.cover || '',
        gallery: form.gallery || [],
        link,
        featured: !!form.featured,
        soldOut: !!form.soldOut,
        order: Number(form.order) || 0,
      }),
    )
  }

  const remove = () => {
    if (window.confirm(`Xóa "${product.data.title}" khỏi website?`)) run(() => onDelete(product.slug))
  }

  return (
    <dialog
      ref={ref}
      className="qt-dialog"
      aria-label="Sản phẩm"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault()
        tryClose()
      }}
    >
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="admin-fieldset admin-dialog-fields">
          <div className="qt-dialog-head">
            <h2>{isNew ? 'Thêm sản phẩm' : 'Sửa sản phẩm'}</h2>
            <button type="button" className="qt-icon-btn" aria-label="Đóng" onClick={tryClose}>
              <AdminIcon name="close" />
            </button>
          </div>

          <div className="qt-dialog-body">
            <div className="qt-row">
              <label className="qt-field">
                <span className="qt-label">Tên sản phẩm</span>
                <input className="qt-input" required {...text('title')} />
              </label>
              <label className="qt-field">
                <span className="qt-label">Giá tiền (VNĐ)</span>
                <input
                  className="qt-input"
                  placeholder={
                    variants.length
                      ? 'Giá được đặt theo từng phân loại bên dưới'
                      : 'Ví dụ: 45000 (để trống nếu Liên hệ)'
                  }
                  disabled={variants.length > 0}
                  {...text('price')}
                />
              </label>
            </div>

            <div className="qt-row">
              <label className="qt-field">
                <span className="qt-label">Cân nặng 1 sản phẩm (kg) — để tính phí ship, khách không thấy</span>
                <input
                  className="qt-input"
                  inputMode="decimal"
                  placeholder={
                    variants.length
                      ? 'Nhập cân nặng ở từng phân loại bên dưới'
                      : `Ví dụ: 0.2 (để trống thì tính ${DEFAULT_WEIGHT_KG} kg)`
                  }
                  disabled={variants.length > 0}
                  {...text('weight')}
                  value={variants.length ? '' : (form.weight ?? '')} // cân nặng chung ẩn đi, đã chuyển vào phân loại khi lưu
                />
              </label>
              <label className="qt-field">
                <span className="qt-label">Tồn kho — tự trừ khi khách đặt, tự cộng khi hủy đơn</span>
                <input
                  className="qt-input"
                  inputMode="numeric"
                  placeholder={
                    variants.length ? 'Nhập tồn kho ở từng phân loại bên dưới' : 'Ví dụ: 20 (0 = hết hàng, trống = không giới hạn)'
                  }
                  disabled={variants.length > 0}
                  {...text('stock')}
                />
              </label>
            </div>

            <VariantsEditor variants={variants} productWeight={form.weight} onChange={set('variants')} />

            <label className="qt-field">
                <span className="qt-label">Danh mục</span>
                <select
                  className="qt-input"
                  value={form.categoryId}
                  onChange={(e) => {
                    const c = categories.find((item) => item.id === e.target.value)
                    setForm((prev) => ({ ...prev, categoryId: c?.id || '', category: c?.name || '' }))
                  }}
                >
                  <option value="">Chưa có danh mục</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

            {!categories.length && (
              <p className="qt-hint">
                Tạo danh mục trong tab “Danh mục” trước để xếp sản phẩm vào nhóm.
              </p>
            )}
            <label className="qt-field">
              <span className="qt-label">Câu giới thiệu ngắn — hiện trên thẻ sản phẩm và ngay dưới giá</span>
              <textarea className="qt-input" rows={2} {...text('summary')} />
            </label>
            <label className="qt-field">
              <span className="qt-label">Mô tả đầy đủ — hiện trong khung “Mô tả sản phẩm” ở trang chi tiết</span>
              <textarea className="qt-input" rows={5} {...text('description')} />
              <span className="qt-hint">Để trống một dòng để xuống đoạn mới.</span>
            </label>

            <ImageField label="Ảnh đại diện" value={form.cover} onChange={set('cover')} onError={setError} />
            <GalleryField
              label="Thư viện ảnh"
              value={form.gallery || []}
              onChange={set('gallery')}
              onError={setError}
            />

            <label className="qt-field">
              <span className="qt-label">Liên kết ngoài (không bắt buộc)</span>
              <input className="qt-input" type="url" placeholder="https://" {...text('link')} />
              <span className="qt-hint">
                Có link thì trang sản phẩm hiện nút “Xem thêm ở trang ngoài” (ví dụ link video hoặc trang hãng).
              </span>
            </label>
            <label className="qt-check">
              <input
                type="checkbox"
                checked={!!form.featured}
                onChange={(e) => set('featured')(e.target.checked)}
              />
              Đánh dấu nổi bật
            </label>
            <label className="qt-check">
              <input
                type="checkbox"
                checked={!!form.soldOut}
                onChange={(e) => set('soldOut')(e.target.checked)}
              />
              {variants.length
                ? 'Tạm ngừng bán cả sản phẩm (mọi phân loại đều không thêm vào giỏ được)'
                : 'Tạm ngừng bán (khách vẫn xem được nhưng không thêm vào giỏ được)'}
            </label>
            <p className="qt-hint">
              Hết hàng thật thì nhập tồn kho là 0, nhập lại số mới là web tự mở bán. Ô tick này dùng khi muốn
              ngừng bán dù vẫn còn hàng; nhớ bỏ tick khi bán lại.
            </p>
          </div>

          <div className="qt-dialog-foot">
            {error && (
              <p className="qt-error" role="alert">
                {error}
              </p>
            )}
            {!isNew && (
              <button type="button" className="qt-btn danger" disabled={busy} onClick={remove}>
                <AdminIcon name="trash" /> Xóa
              </button>
            )}
            <span className="qt-spacer" />
            <button type="button" className="qt-btn ghost" disabled={busy} onClick={tryClose}>
              Hủy
            </button>
            <button type="submit" className="qt-btn" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu sản phẩm'}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  )
}
