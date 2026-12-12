import { products, site } from '../shared/content.js'
import { cartShipping, findVariant, isSoldOut, stockOf, unitPriceOf } from '../shared/price.js'
import { useCart } from './cart.js'

// Ghép từng dòng giỏ với thông tin sản phẩm hiện tại + tính tiền (dùng ở trang Giỏ hàng và giỏ hàng mở nhanh).
export function useCartLines() {
  const cart = useCart()
  const items = cart.items
    .map(({ slug, variantId, quantity }) => {
      const product = products.find((p) => p.slug === slug)
      if (!product) return null
      return {
        ...product,
        quantity,
        variantId,
        variant: findVariant(product, variantId),
        unitPrice: unitPriceOf(product, variantId),
        soldOut: isSoldOut(product, variantId),
        stock: stockOf(product, variantId),
      }
    })
    .filter(Boolean)
  const totalPrice = items.reduce((sum, p) => sum + p.unitPrice * p.quantity, 0)
  const shipping = cartShipping(items, site.shipping) // tính theo cân nặng, khách chỉ thấy số tiền
  return { ...cart, items, totalPrice, shipping }
}
