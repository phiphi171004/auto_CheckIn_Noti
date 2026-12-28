import { useCallback, useEffect, useState } from 'react'
import EmptyState from './EmptyState'
import Icon from './Icon'
import Pill from './Pill'
import { api } from '../lib/api'
import { accountName, formatNumber, humanError } from '../lib/format'

function taskStatusMeta(entry, waitSeconds, isRunning) {
  if (entry.status === 'COMPLETED') {
    return { label: 'Đã xong', tone: 'positive' }
  }
  if (entry.status === 'CURRENT') {
    if (waitSeconds > 0) {
      return {
        label: isRunning ? `Đang chờ ${waitSeconds}s` : `Chờ ${waitSeconds}s`,
        tone: 'neutral'
      }
    }
    if (isRunning) {
      return { label: 'Đang làm...', tone: 'positive' }
    }
    return { label: 'Sẵn sàng', tone: 'neutral' }
  }
  return { label: 'Đang khóa', tone: 'neutral' }
}

export default function DailyTasksView({
  pending,
  onRunOne,
  onRunAll
}) {
  const [items, setItems] = useState([])
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fetchedAt, setFetchedAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const data = await api.dailyTasksList()
      setItems(data.accounts || [])
      setJob(data.job || null)
      const ts = Date.now()
      setFetchedAt(ts)
      setNow(ts)
    } catch (err) {
      if (!silent) setError(humanError(err, 'Không tải được danh sách nhiệm vụ ngày.'))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!job?.running) return undefined
    const poller = setInterval(() => load({ silent: true }), 5000)
    return () => clearInterval(poller)
  }, [job?.running, load])

  const hasWait = items.some((acc) => {
    const initial = Number(acc.nextTask?.wait) || 0
    if (initial <= 0) return false
    const elapsed = Math.floor((now - fetchedAt) / 1000)
    return initial - elapsed > 0
  })

  useEffect(() => {
    if (!hasWait) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [hasWait])

  const handleRunAll = async () => {
    await onRunAll()
    await load()
  }

  const handleRunOne = async (acc) => {
    await onRunOne({
      id: acc.accountId,
      email: acc.email,
      phoneNumber: acc.phoneNumber,
      userName: acc.userName
    })
    await load()
  }

  const runningAll = pending.has('daily-all') || Boolean(job?.running)
  const elapsedSec = Math.max(0, Math.floor((now - fetchedAt) / 1000))

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Nhiệm vụ ngày</h1>
          <p className="sub">
            Bấm Làm tất cả để server tự chạy ngầm hết chuỗi NV (chờ 60s/lượt), tắt web vẫn chạy.
          </p>
        </div>
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={() => load()}
            disabled={loading}
          >
            {loading ? 'Đang tải...' : 'Tải lại'}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={handleRunAll}
            disabled={runningAll || items.length === 0}
          >
            <Icon name="bolt" size={16} />
            {runningAll ? 'Đang chạy ngầm...' : 'Làm tất cả'}
          </button>
        </div>
      </div>

      {job?.running ? (
        <div className="banner" role="status" style={{ marginBottom: 16 }}>
          <span className="banner-icon">
            <Icon name="bolt" size={18} />
          </span>
          <div>
            <p className="banner-title">Đang chạy ngầm trên server</p>
            <p>
              Đã xong {job.completedTasks} NV (+{formatNumber(job.earnedPoints)} xu) ·{' '}
              {job.doneAccounts}/{job.totalAccounts} tài khoản hoàn tất. Có thể tắt web, mở lại sẽ thấy tiến độ.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <section className="panel list-panel">
          <EmptyState
            title="Không tải được nhiệm vụ"
            copy={error}
            action={
              <button type="button" className="btn" onClick={load}>
                Thử lại
              </button>
            }
          />
        </section>
      ) : loading && items.length === 0 ? (
        <section className="panel list-panel">
          <EmptyState title="Đang tải tiến độ nhiệm vụ..." copy="Chờ một chút." />
        </section>
      ) : items.length === 0 ? (
        <section className="panel list-panel">
          <EmptyState title="Chưa có tài khoản nào" copy="Thêm tài khoản trước để xem nhiệm vụ." />
        </section>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {items.map((acc) => {
            const label = accountName({
              id: acc.accountId,
              email: acc.email,
              phoneNumber: acc.phoneNumber,
              userName: acc.userName
            })
            const tasks = acc.tasks || []
            const completed = acc.completedCount ?? tasks.filter((t) => t.status === 'COMPLETED').length
            const total = tasks.length
            const rawWait = Number(acc.nextTask?.wait) || 0
            const waitLeft = Math.max(0, rawWait - elapsedSec)
            const busy = pending.has(`daily-${acc.accountId}`) || runningAll
            const allDone = total > 0 && completed >= total

            return (
              <section key={acc.accountId} className="panel list-panel">
                <div
                  className="title-row"
                  style={{ padding: '16px 20px 12px', marginBottom: 0 }}
                >
                  <div>
                    <strong>{label}</strong>
                    <p className="sub" style={{ marginTop: 4 }}>
                      {acc.success
                        ? `${completed}/${total} nhiệm vụ · ${formatNumber(acc.totalPoints || 0)} xu hôm nay${waitLeft > 0 ? ` · mở khóa sau ${waitLeft}s` : ''}`
                        : acc.error || 'Lỗi tải nhiệm vụ'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleRunOne(acc)}
                    disabled={!acc.isActive || !acc.success || busy || allDone || waitLeft > 0}
                  >
                    <Icon name="bolt" size={15} />
                    {busy
                      ? 'Đang làm...'
                      : allDone
                        ? 'Đã xong hết'
                        : waitLeft > 0
                          ? `Chờ ${waitLeft}s`
                          : 'Làm NV'}
                  </button>
                </div>

                {acc.success && tasks.length > 0 ? (
                  <div className="table-wrap">
                    <table className="tbl stack">
                      <thead>
                        <tr>
                          <th>Nhiệm vụ</th>
                          <th className="n">Điểm</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.map((entry) => {
                          const meta = taskStatusMeta(entry, waitLeft, busy && !allDone)
                          return (
                            <tr key={entry.task.id}>
                              <td data-label="Nhiệm vụ">
                                <span>{entry.task.name}</span>
                              </td>
                              <td className="n" data-label="Điểm">
                                <strong>+{formatNumber(entry.task.point)} xu</strong>
                              </td>
                              <td data-label="Trạng thái">
                                <Pill tone={meta.tone}>{meta.label}</Pill>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
