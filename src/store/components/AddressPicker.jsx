import { useEffect, useState } from 'react'
import { ADDRESS_TYPES, emptyAddress, loadAddressData } from '../../shared/address.js'

const pick = (list, code) => {
  const found = list?.find((item) => item[0] === code)
  return found ? { code: found[0], name: found[1], children: found[2] } : null
}

function Select({ label, value, options, placeholder, disabled, onChange, error }) {
  return (
    <label className="order-field">
      <span>{label}</span>
      <select
        value={value ?? ''}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">{placeholder}</option>
        {options?.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

// value: { addressType, province, district, ward, street } — province/district/ward dạng { code, name }.
export default function AddressPicker({ value, onChange, errors = {}, legend = 'Địa chỉ nhận hàng' }) {
  const [data, setData] = useState({})
  const [loadError, setLoadError] = useState('')
  const type = value.addressType

  useEffect(() => {
    let cancelled = false
    loadAddressData(type).then(
      (list) => !cancelled && setData((d) => ({ ...d, [type]: list })),
      (e) => !cancelled && setLoadError(e.message),
    )
    return () => {
      cancelled = true
    }
  }, [type])

  const provinces = data[type]
  const province = pick(provinces, value.province?.code)
  const district = type === 'old' ? pick(province?.children, value.district?.code) : null
  const wards = type === 'old' ? district?.children : province?.children
  const strip = (item) => item && { code: item.code, name: item.name }
  const set = (change) => onChange({ ...value, ...change })

  return (
    <fieldset className="address-picker">
      <legend>{legend}</legend>
      <div className="address-type" role="radiogroup" aria-label="Kiểu địa chỉ">
        {ADDRESS_TYPES.map(([key, label, hint]) => (
          <label key={key} className={type === key ? 'on' : ''}>
            <input
              type="radio"
              name="address-type"
              value={key}
              checked={type === key}
              onChange={() => onChange({ ...emptyAddress, addressType: key, street: value.street })}
            />
            <strong>{label}</strong>
            <small>{hint}</small>
          </label>
        ))}
      </div>
      {loadError && <p className="order-error">{loadError}</p>}
      <div className={`address-selects ${type}`}>
        <Select
          label="Tỉnh / thành phố"
          value={value.province?.code}
          options={provinces}
          placeholder={provinces ? 'Chọn tỉnh / thành' : 'Đang tải…'}
          disabled={!provinces}
          error={errors.province}
          onChange={(code) => set({ province: strip(pick(provinces, code)), district: null, ward: null })}
        />
        {type === 'old' && (
          <Select
            label="Quận / huyện"
            value={value.district?.code}
            options={province?.children}
            placeholder="Chọn quận / huyện"
            disabled={!province}
            error={errors.district}
            onChange={(code) => set({ district: strip(pick(province?.children, code)), ward: null })}
          />
        )}
        <Select
          label="Phường / xã"
          value={value.ward?.code}
          options={wards}
          placeholder="Chọn phường / xã"
          disabled={!wards}
          error={errors.ward}
          onChange={(code) => set({ ward: strip(pick(wards, code)) })}
        />
      </div>
      <label className="order-field">
        <span>Địa chỉ cụ thể</span>
        <input
          autoComplete="address-line1"
          maxLength={200}
          placeholder="Số nhà, tên đường, tòa nhà…"
          value={value.street}
          aria-invalid={errors.street ? 'true' : undefined}
          onChange={(e) => set({ street: e.target.value })}
        />
      </label>
    </fieldset>
  )
}
