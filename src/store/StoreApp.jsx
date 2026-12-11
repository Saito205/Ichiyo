import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { findProduct, site } from '../shared/content.js'
import { loadStock, useStockVersion } from '../shared/stock.js'
import useHash from '../shared/useHash.js'
import Footer from './components/Footer.jsx'
import Header from './components/Header.jsx'
import ProductModal from './components/ProductModal.jsx'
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
import Products from './pages/Products.jsx'
import Register from './pages/Register.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import { productSlugFromHash, routeFromHash } from './routes.js'
import usePagePop from './usePagePop.js'
import useStorefrontTheme from './useStorefrontTheme.js'

const pages = { home: Home, products: Products, cart: Cart, order: OrderLookup, 'my-orders': MyOrders, pay: Pay, login: Login, register: Register, account: Account, 'forgot-password': ForgotPassword, 'reset-password': ResetPassword, 'change-password': ChangePassword, 'change-email': ChangeEmail, 'not-found': NotFound }

// Nội dung một trang + cửa sổ chi tiết sản phẩm (mở được từ mọi trang có sản phẩm).
// Mở bằng link riêng (#/products/<mã>) thì sản phẩm lấy từ đường dẫn; đóng lại thì bỏ mã khỏi đường dẫn.
function PageView({ page, linkedSlug, pageHref }) {
  const [picked, setPicked] = useState(null)
  const mainRef = useRef(null)
  usePagePop(mainRef, page)
  const Page = pages[page]
  const linked = linkedSlug ? findProduct(linkedSlug) : null
  const selected = linked || picked
  const close = () => (linked ? window.location.replace(pageHref) : setPicked(null))
  return (
    <>
      {/* key theo trang: đổi trang thì <main> dựng lại và chạy hiệu ứng hiện dần (page-enter) và các khối nảy lên lần lượt (usePagePop) */}
      <main id="main-content" key={page} className="page-enter" ref={mainRef}>
        {linkedSlug && !linked && (
          <div className="wrap">
            <p className="missing-product" role="alert">
              Sản phẩm trong link này không còn trên web (có thể tiệm đã gỡ hoặc đổi tên).
              <a href={pageHref} className="text-link">
                Xem các sản phẩm khác
              </a>
            </p>
          </div>
        )}
        <Page onOpen={setPicked} />
      </main>
      {selected && (
        <ProductModal key={selected.slug} product={selected} onClose={close} />
      )}
    </>
  )
}

export default function StoreApp() {
  const hash = useHash()
  const route = routeFromHash(hash)
  const themeStyle = useStorefrontTheme(site.theme)
  // Tồn kho từ máy chủ: đổi số thì cả cửa hàng vẽ lại (thẻ sản phẩm, giỏ, cửa sổ chi tiết).
  useStockVersion()

  // Tải tồn kho khi mở web / chuyển trang; vào giỏ hàng thì luôn lấy số mới nhất (khách khác có thể vừa đặt).
  useEffect(() => {
    loadStock({ force: route.key === 'cart' })
  }, [route.key])

  // useLayoutEffect: đặt tên tab trước, để cửa sổ chi tiết sản phẩm (useEffect) ghi đè bằng tên món khi mở bằng link.
  useLayoutEffect(() => {
    document.title = `${route.label} | ${site.name || 'Ichiyo'}`
  }, [route])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [route])

  return (
    <div className="storefront" style={themeStyle}>
      <Header page={route.key} />
      <PageView key={route.key} page={route.key} linkedSlug={productSlugFromHash(hash)} pageHref={route.href} />
      <Footer />
    </div>
  )
}
