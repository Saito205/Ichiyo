import { useState } from 'react'
import { categoryFor } from '../../shared/catalog.js'
import { parsePrice, parseWeight } from '../../shared/price.js'
import { searchText } from '../../shared/text.js'
import AdminIcon from '../components/AdminIcon.jsx'
import ProductRow from '../components/ProductRow.jsx'
import ProductEditor from './ProductEditor.jsx'

const emptyProduct = (order) => ({
  title: '',
  price: '',
  weight: '',
  stock: '',
  variants: [],
  category: '',
  categoryId: '',
  summary: '',
  description: '',
  cover: '',
  gallery: [],
  link: '',
  featured: false,
  soldOut: false,
  order,
})

// Những thông tin sản phẩm còn thiếu (hiện dấu đỏ để tiệm điền cho đủ).
function missingInfo(data, categories) {
  const missing = []
  if (!String(data.title || '').trim()) missing.push('tên')
  if (!data.cover) missing.push('ảnh')
  if (!categoryFor(data, categories)) missing.push('danh mục')
  const variants = Array.isArray(data.variants) ? data.variants : []
  if (variants.length ? variants.some((v) => !parsePrice(v.price)) : !String(data.price ?? '').trim()) missing.push('giá')
  if (!String(data.description || '').trim()) missing.push('mô tả')
  // Có phân loại thì cân nặng nằm ở từng phân loại.
  if (variants.length ? variants.some((v) => !parseWeight(v.weight)) : !parseWeight(data.weight)) missing.push('cân nặng')
  return missing
}

const ALL = 'all'
const NONE = 'none' // chưa có danh mục
const INCOMPLETE = 'incomplete'

export default function ProductsTab({ products, categories, onSave, onDelete, onReload }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState(ALL)
  const [editing, setEditing] = useState(null) // { slug, data }; slug = null là sản phẩm mới

  const rows = products.map((p) => ({
    ...p,
    categoryId: categoryFor(p.data, categories)?.id || NONE,
    missing: missingInfo(p.data, categories),
  }))
  const incomplete = rows.filter((p) => p.missing.length).length
  const filters = [
    [ALL, 'Tất cả', rows.length],
    ...categories.map((c) => [c.id, c.name, rows.filter((p) => p.categoryId === c.id).length]),
    [NONE, 'Chưa có danh mục', rows.filter((p) => p.categoryId === NONE).length],
    [INCOMPLETE, 'Thiếu thông tin', incomplete],
  ].filter(([key, , n]) => key === ALL || key === INCOMPLETE || n > 0)

  // Tìm không cần gõ dấu: "bia lanh" vẫn ra "Bìa lạnh".
  const keyword = searchText(q)
  const shown = rows
    .filter((p) => filter === ALL || (filter === INCOMPLETE ? p.missing.length > 0 : p.categoryId === filter))
    .filter((p) => searchText(`${p.data.title} ${p.data.category ?? ''}`).includes(keyword))
  const create = () => {
    const nextOrder = Math.max(0, ...products.map((p) => p.data.order ?? 0)) + 1
    setEditing({ slug: null, data: emptyProduct(nextOrder) })
  }

  return (
    <>
      <div className="qt-toolbar">
        <label className="qt-search">
          <AdminIcon name="search" />
          <input
            type="search"
            placeholder="Tìm sản phẩm"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Tìm sản phẩm"
          />
        </label>
        <button type="button" className="qt-icon-btn" aria-label="Tải lại danh sách" onClick={onReload}>
          <AdminIcon name="refresh" />
        </button>
        <button type="button" className="qt-btn" onClick={create}>
          <AdminIcon name="plus" /> Thêm sản phẩm
        </button>
      </div>

      <div className="qt-orders-filters qt-product-filters" role="group" aria-label="Lọc theo danh mục">
        {filters.map(([key, label, n]) => (
          <button
            key={key}
            type="button"
            className={`${key === INCOMPLETE ? 'is-warn' : ''} ${filter === key ? 'on' : ''}`}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label} <span>{n}</span>
          </button>
        ))}
      </div>

      <p className="qt-count" role="status">
        {shown.length === products.length
          ? `${products.length} sản phẩm`
          : `${shown.length} / ${products.length} sản phẩm`}
        {incomplete > 0 && <span className="qt-count-warn"> · {incomplete} sản phẩm thiếu thông tin</span>}
      </p>

      {shown.length === 0 ? (
        <p className="qt-empty">
          {products.length
            ? 'Không có sản phẩm khớp.'
            : 'Chưa có sản phẩm. Bấm “Thêm sản phẩm” để tạo cái đầu tiên.'}
        </p>
      ) : (
        <ul className="qt-list qt-stagger">
          {shown.map((p) => (
            <li key={p.slug}>
              <ProductRow
                product={p}
                className={`qt-item ${p.missing.length ? 'is-incomplete' : ''}`}
                onClick={() => setEditing(p)}
              >
                {p.missing.length > 0 && (
                  <span className="qt-missing" title={`Còn thiếu: ${p.missing.join(', ')}`}>
                    <span className="qt-missing-dot" aria-hidden="true">
                      !
                    </span>
                    Thiếu {p.missing.join(', ')}
                  </span>
                )}
                <span className="qt-item-edit">
                  <AdminIcon name="edit" /> Sửa
                </span>
              </ProductRow>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <ProductEditor
          key={editing.slug ?? 'new'}
          product={editing}
          categories={categories}
          onSave={onSave}
          onDelete={onDelete}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
