// Tạo nội dung mã VietQR (chuẩn EMVCo của NAPAS) để app ngân hàng nào quét cũng điền sẵn:
// ngân hàng + số tài khoản nhận, số tiền, nội dung chuyển khoản. Tạo ngay trên máy, không gọi dịch vụ ngoài.

export const BANKS = { 970436: 'Vietcombank' }
export const bankName = (bin) => BANKS[bin] || `Ngân hàng ${bin}`

const field = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`

// CRC-16/CCITT-FALSE (đa thức 0x1021, bắt đầu 0xFFFF) — 4 ký tự cuối của mã.
export function crc16(text) {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

// Nội dung chuyển khoản: chỉ chữ không dấu, số, khoảng trắng (app ngân hàng hay cắt ký tự lạ).
export const cleanTransferNote = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .slice(0, 50)

export function vietQrPayload({ bankBin, accountNo, amount, note }) {
  const account = field('00', 'A000000727') + field('01', field('00', bankBin) + field('01', accountNo)) + field('02', 'QRIBFTTA')
  const money = Math.round(Number(amount) || 0)
  const info = cleanTransferNote(note)
  const body =
    field('00', '01') +
    field('01', money > 0 ? '12' : '11') + // 12: mã dùng 1 lần có số tiền; 11: mã tĩnh
    field('38', account) +
    field('53', '704') + // VND
    (money > 0 ? field('54', String(money)) : '') +
    field('58', 'VN') +
    (info ? field('62', field('08', info)) : '') +
    '6304'
  return body + crc16(body)
}
