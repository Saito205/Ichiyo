import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { findProduct, site } from '../shared/content.js'
import { loadStock, useStockVersion } from '../shared/stock.js'
import useHash from '../shared/useHash.js'
import CartDrawer from './components/CartDrawer.jsx'
import Footer from './components/Footer.jsx'
import Header from './components/Header.jsx'
import Cart from './pages/Cart.jsx'
import ChangeEmail from './pages/ChangeEmail.jsx'
import ChangePassword from './pages/ChangePassword.jsx'
import Home from './pages/Home.jsx'
import Account from './pages/Account.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import Login from './pages/Login.jsx'
import MyOrders from './pages/MyOrders.jsx'
import NotFound from './pages/NotFound.jsx'
import OrderLookup from './pages/OrderLookup.jsx'
import Pay from './pages/Pay.jsx'
import ProductDetail from './pages/ProductDetail.jsx'
import Products from './pages/Products.jsx'
import Register from './pages/Register.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import Security from './pages/Security.jsx'
import { arrive, trackScroll } from './navState.js'
import { productSlugFromHash, routeFromHash } from './routes.js'
import usePagePop from './usePagePop.js'
import useStorefrontTheme from './useStorefrontTheme.js'

const pages = { home: Home, products: Products, product: ProductDetail, cart: Cart, order: OrderLookup, 'my-orders': MyOrders, pay: Pay, login: Login, register: Register, account: Account, security: Security, 'forgot-password': ForgotPassword, 'reset-password': ResetPassword, 'change-password': ChangePassword, 'change-email': ChangeEmail, 'not-found': NotFound }

// Nội dung một trang. StoreApp đổi key theo trang nên <main> dựng lại, chạy hiệu ứng hiện dần (page-enter)
// và các khối nảy lên lần lượt (usePagePop).
function PageView({ page }) {
  const mainRef = useRef(null)
  usePagePop(mainRef, page)
  const Page = pages[page]
  return (
    <main id="main-content" className="page-enter" ref={mainRef}>
      <Page />
    </main>
  )
}

export default function StoreApp() {
  const hash = useHash()
  const route = routeFromHash(hash)
  const slug = productSlugFromHash(hash)
  const page = slug ? 'product' : route.key
  // Trang Sản phẩm dựng lại khi đổi danh mục trên đường dẫn; trang chi tiết dựng lại khi đổi sản phẩm.
  const viewKey = slug || page === 'products' ? hash : page
  const themeStyle = useStorefrontTheme(site.theme)
  // Giỏ hàng mở nhanh: nhớ đang mở ở trang nào, chuyển trang thì tự đóng.
  const [cartOpenAt, setCartOpenAt] = useState(null)
  // Sang trang khác là đóng hẳn (không tự mở lại khi khách bấm Quay lại).
  if (cartOpenAt !== null && cartOpenAt !== hash) setCartOpenAt(null)
  const closeCart = useCallback(() => setCartOpenAt(null), [])
  // Tồn kho từ máy chủ: đổi số thì cả cửa hàng vẽ lại (thẻ sản phẩm, giỏ, trang chi tiết).
  useStockVersion()

  // Tải tồn kho khi mở web / chuyển trang; vào giỏ hàng thì luôn lấy số mới nhất (khách khác có thể vừa đặt).
  useEffect(() => {
    loadStock({ force: route.key === 'cart' })
  }, [route.key, slug])

  useLayoutEffect(() => {
    document.title = `${(slug && findProduct(slug)?.title) || route.label} | ${site.name || 'Ichiyo'}`
  }, [route, slug])

  // Trang mới thì lên đầu trang; bấm Quay lại thì về đúng chỗ đang xem.
  useEffect(trackScroll, [])
  useLayoutEffect(() => {
    window.scrollTo({ top: arrive(), behavior: 'instant' })
  }, [hash])

  return (
    <div className="storefront" style={themeStyle}>
      <Header page={route.key} onCart={() => setCartOpenAt(hash)} />
      <PageView key={viewKey} page={page} />
      <Footer />
      {cartOpenAt === hash && route.key !== 'cart' && <CartDrawer onClose={closeCart} />}
    </div>
  )
}
