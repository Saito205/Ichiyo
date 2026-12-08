// Bộ icon pastel hai màu (tự vẽ, theo phong cách "vườn nắng") cho thanh điều hướng và menu tài khoản.
// Màu cố định trong hình nên luôn tươi, không theo màu chữ. Dùng: <CuteIcon name="home" size={28} />
const PINK = '#ff92b4'
const PINK_SOFT = '#ffd6e2'
const MINT = '#11bd9a'
const MINT_SOFT = '#dcf6f4'
const ORANGE = '#f2aa5c'
const ORANGE_SOFT = '#ffe6cc'
const GREEN = '#7cc98a'
const SUN = '#fbd24e'
const line = { fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }

const shapes = {
  // Ngôi nhà vàng, mái hồng, cửa cam
  home: (
    <>
      <path d="M4.5 11 12 4.5l7.5 6.5v8.6a1.4 1.4 0 0 1-1.4 1.4H5.9a1.4 1.4 0 0 1-1.4-1.4Z" fill="#fff4bf" stroke={SUN} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M3 11.6 12 3.8l3.6 3.1" {...line} stroke={PINK} strokeWidth="2.2" />
      <rect x="13.2" y="14" width="4" height="7" rx="1" fill={ORANGE} />
    </>
  ),
  // Bông hoa hồng có lá xanh
  products: (
    <>
      <path d="M12 14.5V21" {...line} stroke={GREEN} strokeWidth="1.9" />
      <path d="M12 18.6c1.6-2.5 3.9-3.1 5.6-2.5-.6 2.1-2.9 3.4-5.6 2.5Z" fill="#bef7a4" />
      {[[12, 5.6], [16.2, 9.6], [12, 13.6], [7.8, 9.6]].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3" fill={PINK_SOFT} stroke={PINK} strokeWidth="1.5" />
      ))}
      <circle cx="12" cy="9.6" r="2.3" fill={SUN} />
    </>
  ),
  // Cuốn sách mở hai tông hồng, dải đánh dấu cam
  guide: (
    <>
      <path d="M2.8 5.6c3.1-1 6.1-.5 9.2 1.6v13.2c-3.1-2.1-6.1-2.5-9.2-1.6Z" fill="#ff92b4" />
      <path d="M21.2 5.6c-3.1-1-6.1-.5-9.2 1.6v13.2c3.1-2.1 6.1-2.5 9.2-1.6Z" fill="#ffc6d9" />
      <path d="M15.4 4.3v5.2l1.4-1 1.4 1V4.6" fill={ORANGE} />
    </>
  ),
  // Túi mua sắm xanh bạc hà, góc hồng
  cart: (
    <>
      <path d="M5 8.2h14l-1 12.2a1.5 1.5 0 0 1-1.5 1.4h-9A1.5 1.5 0 0 1 6 20.4Z" fill={MINT_SOFT} stroke={MINT} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12.6 13.2h6l-.6 7.2a1.5 1.5 0 0 1-1.5 1.4h-3.9Z" fill="#ff92b4" />
      <path d="M9 8.2V6.7a3 3 0 0 1 6 0v1.5" {...line} stroke={MINT} />
    </>
  ),
  // Sổ đơn hàng màu cam
  orders: (
    <>
      <rect x="5" y="3.4" width="14" height="17.2" rx="2.2" fill={ORANGE_SOFT} stroke={ORANGE} strokeWidth="1.6" />
      <path d="M10 8.4h5.5M10 12h5.5M10 15.6h3.5" {...line} stroke={ORANGE} />
      <circle cx="7.8" cy="8.4" r="1" fill={PINK} />
      <circle cx="7.8" cy="12" r="1" fill={PINK} />
      <circle cx="7.8" cy="15.6" r="1" fill={PINK} />
    </>
  ),
  // Tra cứu đơn: tờ đơn bạc hà + kính lúp hồng
  order: (
    <>
      <rect x="4" y="3.4" width="12" height="16" rx="2" fill={MINT_SOFT} stroke={MINT} strokeWidth="1.6" />
      <path d="M7.4 8h5.2M7.4 11.4h3" {...line} stroke={MINT} />
      <circle cx="15.2" cy="15" r="3.7" fill="#fff" stroke={PINK} strokeWidth="1.8" />
      <path d="m17.9 17.7 2.6 2.6" {...line} stroke={PINK} strokeWidth="2.1" />
    </>
  ),
  // Tài khoản: bé mặt cười xanh lá, má hồng
  user: (
    <>
      <circle cx="12" cy="12" r="8.8" fill="#d2f5c2" stroke={GREEN} strokeWidth="1.6" />
      <circle cx="9.3" cy="11" r="1.15" fill="#576771" />
      <circle cx="14.7" cy="11" r="1.15" fill="#576771" />
      <path d="M10.1 14.1c1.1 1 2.7 1 3.8 0" {...line} stroke="#576771" strokeWidth="1.4" />
      <circle cx="7.5" cy="13.6" r="1.2" fill="#ff92b4" />
      <circle cx="16.5" cy="13.6" r="1.2" fill="#ff92b4" />
    </>
  ),
  // Bánh răng cam, nhụy hồng
  settings: (
    <>
      <path
        d="M12 3.4l1.6 1.9 2.4-.6.7 2.4 2.4.7-.6 2.4 1.9 1.6-1.9 1.6.6 2.4-2.4.7-.7 2.4-2.4-.6L12 20.6l-1.6-1.9-2.4.6-.7-2.4-2.4-.7.6-2.4L3.4 12l1.9-1.6-.6-2.4 2.4-.7.7-2.4 2.4.6Z"
        fill="#fff1df" stroke={ORANGE} strokeWidth="1.5" strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="#ff92b4" />
    </>
  ),
  // Cửa bạc hà + mũi tên hồng đi ra
  logout: (
    <>
      <path d="M14 4H7.2a1.6 1.6 0 0 0-1.6 1.6v12.8A1.6 1.6 0 0 0 7.2 20H14Z" fill={MINT_SOFT} stroke={MINT} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M11 12h9.2m-3-3 3 3-3 3" {...line} stroke={PINK} strokeWidth="2" />
    </>
  ),
}

export default function CuteIcon({ name, size = 24 }) {
  return (
    <svg className="cute-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {shapes[name]}
    </svg>
  )
}
