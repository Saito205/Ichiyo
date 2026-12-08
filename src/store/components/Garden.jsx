// Hình trang trí "vườn nắng": hoa, lấp lánh, bụi cây, tiêu đề mục có số lớn. Chỉ để trang trí (aria-hidden).

export function Flower({ size = 28, color = 'var(--petal)', center = 'var(--sun)', className = '' }) {
  return (
    <svg className={`g-flower ${className}`} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {[0, 72, 144, 216, 288].map((r) => (
        <ellipse key={r} cx="20" cy="10.5" rx="7" ry="9.5" fill={color} transform={`rotate(${r} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="5.5" fill={center} />
    </svg>
  )
}

export function Sparkle({ size = 22, color = 'var(--petal)', className = '' }) {
  return (
    <svg className={`g-sparkle ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c.9 6.6 4.4 10.6 12 12-7.6 1.4-11.1 5.4-12 12-.9-6.6-4.4-10.6-12-12C7.6 10.6 11.1 6.6 12 0Z" fill={color} />
    </svg>
  )
}

export function Bush({ className = '' }) {
  return (
    <svg className={`g-bush ${className}`} viewBox="0 0 220 90" aria-hidden="true">
      <path d="M8 90c-6-22 8-40 28-38 2-20 26-30 42-16 10-22 44-22 54 0 16-12 40-2 40 18 22-4 36 16 30 36Z" fill="var(--leafy)" />
      <path d="M40 90c0-14 10-22 22-20 4-12 22-14 28-2 10-8 26-2 26 12" fill="none" stroke="var(--leafy-dark)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="70" cy="48" r="7" fill="var(--petal)" />
      <circle cx="70" cy="48" r="2.6" fill="var(--sun)" />
      <circle cx="150" cy="44" r="6" fill="#fff" />
      <circle cx="150" cy="44" r="2.2" fill="var(--sun-deep)" />
      <circle cx="112" cy="28" r="5" fill="var(--lilac)" />
    </svg>
  )
}

// Tiêu đề mục kiểu poster: số to hồng phía sau, hoa nhỏ, tiêu đề đậm, phụ đề tiếng Anh giãn chữ.
export function SectionHead({ num, title, en, id, subtitle, children }) {
  return (
    <div className="g-head">
      <div className="g-head-main">
        {num && <span className="g-num" aria-hidden="true">{num}</span>}
        <div className="g-head-title">
          <Flower size={26} />
          <h2 id={id}>{title}</h2>
          {en && <span className="g-en" aria-hidden="true">{en}</span>}
        </div>
        {subtitle && <p className="section-subtitle">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
