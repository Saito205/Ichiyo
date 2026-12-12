import Icon from '../components/Icon.jsx'

// Tiêu đề thẻ ở trang Tài khoản: icon trong bong bóng màu + chữ.
export function CardTitle({ as: Tag = 'h2', icon, tint, children }) {
  return (
    <Tag className="account-title">
      <span className={`account-bubble ${tint}`} aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      {children}
    </Tag>
  )
}
