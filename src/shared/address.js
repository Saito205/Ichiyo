// Danh sách đơn vị hành chính Việt Nam (public/data, lấy từ provinces.open-api.vn):
//   new: 34 tỉnh/thành → phường/xã (2 cấp, áp dụng từ 1/7/2025)
//   old: 63 tỉnh/thành → quận/huyện → phường/xã (3 cấp)
// Mỗi mục: [mã, tên, danh sách con]. Chỉ tải khi khách mở form.
const cache = {}
export function loadAddressData(type) {
  cache[type] ??= fetch(`${import.meta.env.BASE_URL}data/vn-address-${type}.json`).then((res) => {
    if (!res.ok) throw new Error('Không tải được danh sách địa chỉ.')
    return res.json()
  })
  cache[type].catch(() => delete cache[type])
  return cache[type]
}

export const ADDRESS_TYPES = [
  ['new', 'Địa chỉ mới (2 cấp)', 'Tỉnh/thành → Phường/xã, theo sắp xếp từ 1/7/2025'],
  ['old', 'Địa chỉ cũ (3 cấp)', 'Tỉnh/thành → Quận/huyện → Phường/xã'],
]

export const emptyAddress = { addressType: 'new', province: null, district: null, ward: null, street: '' }
