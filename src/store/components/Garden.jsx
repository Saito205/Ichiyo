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

// Bông hoa chữ thập: 4 cánh bo tròn + nhụy (kiểu hoa trong minh họa đăng nhập).
function CrossFlower({ x, y, size, petal, center, className = '' }) {
  const s = size / 2
  return (
    <g className={className} transform={`translate(${x} ${y})`}>
      <g className="spin">
        <rect x={-s / 2} y={-s * 1.5} width={s} height={s * 1.2} rx={s / 2} fill={petal} />
        <rect x={-s / 2} y={s * 0.3} width={s} height={s * 1.2} rx={s / 2} fill={petal} />
        <rect x={-s * 1.5} y={-s / 2} width={s * 1.2} height={s} rx={s / 2} fill={petal} />
        <rect x={s * 0.3} y={-s / 2} width={s * 1.2} height={s} rx={s / 2} fill={petal} />
        <circle r={s * 0.55} fill={center} />
      </g>
    </g>
  )
}

// Thân cây cong có lá, đung đưa nhẹ (gốc ở đáy khung).
function Stem({ x, h, lean = 0, color = '#8ccf96', top, className = '' }) {
  const d = `M${x} 200 C ${x} ${200 - h / 2}, ${x + lean} ${200 - h * 0.7}, ${x + lean} ${200 - h}`
  return (
    <g className={`sway ${className}`} style={{ transformOrigin: `${x}px 200px` }}>
      <path d={d} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
      <ellipse cx={x + lean * 0.3 + 9} cy={200 - h * 0.45} rx="10" ry="5" fill={color} transform={`rotate(-30 ${x + lean * 0.3 + 9} ${200 - h * 0.45})`} />
      <ellipse cx={x + lean * 0.5 - 9} cy={200 - h * 0.65} rx="9" ry="4.5" fill={color} transform={`rotate(30 ${x + lean * 0.5 - 9} ${200 - h * 0.65})`} />
      {top}
    </g>
  )
}

// Khung minh họa "vườn" phía trên các trang đăng nhập / đăng ký (hình tự vẽ, chỉ để trang trí).
export function AuthScene() {
  return (
    <svg className="auth-scene" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="38" cy="28" r="58" fill="#9ae1de" />
      <circle cx="372" cy="40" r="44" fill="#fbfb99" />
      <circle cx="300" cy="150" r="70" fill="#fff3a8" opacity=".8" />
      <circle cx="120" cy="170" r="60" fill="#d9f6c8" opacity=".8" />
      <CrossFlower x={62} y={54} size={30} petal="#9ae1de" center="#ff92b4" className="bob" />
      <CrossFlower x={338} y={70} size={34} petal="#ff92b4" center="#9ae1de" className="bob late" />
      <Stem x={36} h={118} lean={8} top={<circle cx="44" cy="82" r="9" fill="#f2aa5c" />} />
      <Stem x={92} h={92} lean={-6} color="#a7dca0" top={<g transform="translate(86 108)"><circle r="11" fill="#ff92b4" /><circle r="4" fill="#fbfb99" /></g>} className="late" />
      <Stem x={300} h={104} lean={10} color="#a7dca0" top={<g transform="translate(310 96)"><circle r="8" fill="#edafef" /><circle cx="-10" cy="6" r="5" fill="#edafef" /><circle cx="9" cy="8" r="5" fill="#edafef" /></g>} />
      <Stem x={360} h={80} lean={-8} top={<circle cx="352" cy="120" r="8" fill="#fff" stroke="#f2aa5c" strokeWidth="3" />} className="late" />
      <g className="twinkle"><path d="M180 30c.6 5 3 7.6 9 9-6 1-8.4 4-9 9-.6-5-3-8-9-9 6-1.4 8.4-4 9-9Z" fill="#ff92b4" /></g>
      <g className="twinkle late"><path d="M240 58c.5 4 2.4 6 7 7-4.6.8-6.5 3-7 7-.5-4-2.4-6.2-7-7 4.6-1 6.5-3 7-7Z" fill="#11bd9a" /></g>
      <g className="twinkle"><path d="M140 24c.4 3 1.8 4.6 5 5.2-3.2.6-4.6 2.2-5 5.2-.4-3-1.8-4.6-5-5.2 3.2-.6 4.6-2.2 5-5.2Z" fill="#f2aa5c" /></g>
      <path d="M0 200 C 30 176, 60 182, 84 192 C 110 170, 150 176, 170 194 C 200 182, 220 186, 236 196 C 262 172, 300 176, 320 192 C 346 178, 380 182, 400 192 L400 200Z" fill="#bef7a4" />
    </svg>
  )
}
