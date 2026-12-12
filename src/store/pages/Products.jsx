import { useEffect, useRef, useState } from 'react'
import { PAGE_SIZE, SORTS, filterProducts, paginate } from '../../shared/catalog.js'
import { categories, products } from '../../shared/content.js'
import CatalogFilters from '../components/CatalogFilters.jsx'
import Icon from '../components/Icon.jsx'
import Pagination from '../components/Pagination.jsx'
import ProductCard from '../components/ProductCard.jsx'
import { mergeHistoryState } from '../navState.js'

const noFilters = { query: '', categoryId: '', sort: 'newest' }

// Bấm danh mục ở trang chủ: "#/products?cat=<mã danh mục>" mở sẵn bộ lọc danh mục đó.
function filtersFromHash() {
  const cat = new URLSearchParams(window.location.hash.split('?')[1] || '').get('cat') || ''
  return categories.some((c) => c.id === cat) ? { ...noFilters, categoryId: cat } : noFilters
}

// Bấm Quay lại từ trang sản phẩm: giữ nguyên bộ lọc + trang đang xem.
const remembered = () => window.history.state?.products

export default function Products() {
  const [filters, setFilters] = useState(() => remembered()?.filters || filtersFromHash())
  const [page, setPage] = useState(() => remembered()?.page || 1)
  const results = useRef(null)
  const { query, categoryId, sort } = filters
  useEffect(() => mergeHistoryState({ products: { filters, page } }), [filters, page])
  const filtered = filterProducts(products, filters, categories)
  const paged = paginate(filtered, page)
  // Từ khóa đang tìm hiện thành thẻ có nút × (danh mục đã hiện sẵn trong ô chọn nên không lặp lại).
  const chips = [query.trim() && { key: 'query', label: `“${query.trim()}”`, clear: { query: '' } }].filter(Boolean)

  // Mỗi lần đổi tìm kiếm / danh mục / sắp xếp thì quay về trang 1.
  const updateFilters = (change) => {
    setFilters((prev) => ({ ...prev, ...change(prev) }))
    setPage(1)
  }
  const goTo = (n) => {
    setPage(n)
    results.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    results.current?.focus({ preventScroll: true })
  }
  const first = (paged.current - 1) * PAGE_SIZE + 1
  const last = Math.min(paged.current * PAGE_SIZE, filtered.length)

  return (
    <section className="wrap products-page">
      <div className="page-heading" data-en="ALL PRODUCTS">
        <h1>Tất cả sản phẩm</h1>
        <p className="page-intro">Tìm theo tên, lọc theo danh mục hoặc sắp xếp theo giá.</p>
      </div>
      <CatalogFilters
        query={query}
        onQuery={(value) => updateFilters(() => ({ query: value }))}
        categories={categories}
        categoryId={categoryId}
        onCategory={(id) => updateFilters(() => ({ categoryId: id }))}
      />
      {chips.length > 0 && (
        <div className="filter-chips" aria-label="Bộ lọc đang áp dụng">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              className="filter-chip"
              aria-label={`Bỏ lọc ${c.label}`}
              onClick={() => updateFilters(() => c.clear)}
            >
              {c.label}
              <Icon name="close" size={14} />
            </button>
          ))}
        </div>
      )}
      <div className="results-heading" ref={results} tabIndex={-1}>
        <p className="count" role="status">
          {filtered.length ? `${first}–${last} / ${filtered.length} sản phẩm` : '0 sản phẩm'}
        </p>
        <div className="results-tools">
          <label className="sort-field">
            <span>Sắp xếp</span>
            <select value={sort} onChange={(e) => updateFilters(() => ({ sort: e.target.value }))}>
              {SORTS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      {paged.items.length ? (
        <div className="product-grid">
          {paged.items.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <h2>Chưa tìm thấy sản phẩm</h2>
          <p>Thử từ khóa khác hoặc chọn danh mục khác nhé.</p>
        </div>
      )}
      <Pagination current={paged.current} pageCount={paged.pageCount} onChange={goTo} />
    </section>
  )
}
