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

// Kiểm tra 1 địa chỉ trước khi lưu: trả về [ô bị lỗi, lời nhắn] hoặc null.
export function addressProblem(a) {
  if (!a.province) return ['province', 'Hãy chọn tỉnh / thành phố.']
  if (a.addressType === 'old' && !a.district) return ['district', 'Hãy chọn quận / huyện.']
  if (!a.ward) return ['ward', 'Hãy chọn phường / xã.']
  if (a.street.trim().length < 3) return ['street', 'Hãy nhập địa chỉ cụ thể (số nhà, tên đường).']
  return null
}
