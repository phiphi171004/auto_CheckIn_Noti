import { useCallback, useEffect, useState } from 'react'
import EmptyState from './EmptyState'
import { api } from '../lib/api'
import { humanError } from '../lib/format'

const VN_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})

// Piggi GraphQL returns true UTC ISO timestamps; formatDateTime in format.js subtracts 7h for DB naive timestamps.
function formatUtcToVn(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return VN_FORMATTER.format(date).replace(', ', ' · ')
}

const RANGES = [
  { id: 'today', label: 'Hôm nay' },
  { id: '7d', label: '7 ngày' }
]

export default function VouchersView({ onNotify }) {
  const [range, setRange] = useState('today')
  const [vouchers, setVouchers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (targetRange, refresh = false) => {
    setLoading(true)
    setError('')
    try {
      const data = await api.newUserVouchers(targetRange, { refresh })
      setVouchers(data.vouchers || [])
    } catch (err) {
      setError(humanError(err, 'Không tải được mã New users.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(range)
  }, [load, range])

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code)
      onNotify(`Đã copy mã ${code}.`, 'positive')
    } catch {
      onNotify(`Không copy tự động được, mã: ${code}`, 'neutral')
    }
  }

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Mã New users</h1>
          <p className="sub">
            Lọc trực tiếp từ chủ đề New users (cat #42), không cần AI.
          </p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => load(range, true)}
          disabled={loading}
        >
          {loading ? 'Đang quét...' : 'Quét lại'}
        </button>
      </div>

      <div className="filters">
        <div className="segmented" role="group" aria-label="Khoảng thời gian">
          {RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={range === item.id}
              onClick={() => setRange(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <span className="filters-label">{vouchers.length} mã tìm thấy</span>
      </div>

      <section className="panel list-panel" aria-label="Danh sách mã giảm giá">
        {error ? (
          <EmptyState
            title="Không tải được mã"
            copy={error}
            action={
              <button type="button" className="btn" onClick={() => load(range)}>
                Thử lại
              </button>
            }
          />
        ) : loading && vouchers.length === 0 ? (
          <EmptyState title="Đang lấy mã từ Deal Feed..." copy="Chờ một chút." />
        ) : vouchers.length === 0 ? (
          <EmptyState
            title={
              range === 'today'
                ? 'Hôm nay chưa có mã mới'
                : 'Không có mã trong 7 ngày gần nhất'
            }
            copy="Bấm Quét lại sau hoặc chuyển sang xem 7 ngày."
            action={
              range === 'today' ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setRange('7d')}
                >
                  Xem 7 ngày
                </button>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="tbl stack">
              <caption className="sr-only">Mã giảm giá New users</caption>
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Mô tả</th>
                  <th>Đăng lúc</th>
                  <th className="n">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {vouchers.map((item) => (
                  <tr key={`${item.postId}-${item.code}`}>
                    <td data-label="Mã">
                      <strong>{item.code}</strong>
                    </td>
                    <td data-label="Mô tả">
                      <span className="cell-sub">{item.summary}</span>
                    </td>
                    <td data-label="Đăng lúc">
                      <span className="cell-sub">
                        {formatUtcToVn(item.createdAt)}
                      </span>
                    </td>
                    <td className="cell-actions" data-label="">
                      <span className="actions">
                        <button
                          type="button"
                          className="btn"
                          onClick={() => copyCode(item.code)}
                        >
                          Copy
                        </button>
                        {item.link ? (
                          <a
                            className="btn"
                            href={item.link}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Mở
                          </a>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
