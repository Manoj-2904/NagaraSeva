
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import '../App.css'

const API_URL = 'http://127.0.0.1:8000'

function formatDate(value) {
  if (!value) return 'Date unavailable'

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
}

function getPhotoUrl(photoUrl) {
  if (!photoUrl) return null

  return photoUrl.startsWith('http')
    ? photoUrl
    : `${API_URL}${photoUrl}`
}

function MyReports() {
  const [darkMode] = useState(
    () => localStorage.getItem('nagarSeva-theme') === 'dark'
  )

  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedReport, setSelectedReport] = useState(null)

  // Notification states
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notificationsLoading, setNotificationsLoading] = useState(true)
  const [notificationError, setNotificationError] = useState('')
  const [updatingNotification, setUpdatingNotification] = useState(null)

  // Report history states
  const [reportHistory, setReportHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')

  const getToken = () =>
    localStorage.getItem('nagarSevaCitizenToken') ||
    sessionStorage.getItem('nagarSevaCitizenToken')

  const fetchReports = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      let token = localStorage.getItem('nagarSevaCitizenToken')

      if (!token) {
        token = sessionStorage.getItem('nagarSevaCitizenToken')

        if (token) {
          localStorage.setItem('nagarSevaCitizenToken', token)

          const oldUser = sessionStorage.getItem(
            'nagarSevaCitizenUser'
          )

          if (oldUser) {
            localStorage.setItem('nagarSevaCitizenUser', oldUser)
          }

          sessionStorage.removeItem('nagarSevaCitizenToken')
          sessionStorage.removeItem('nagarSevaCitizenUser')
        }
      }

      if (!token) {
        throw new Error('Please sign in to view your reports.')
      }

      const response = await fetch(`${API_URL}/api/citizen/reports`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const data = await response.json()

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('nagarSevaCitizenToken')
          localStorage.removeItem('nagarSevaCitizenUser')

          throw new Error('Your session has expired. Please sign in again.')
        }

        throw new Error(data.detail || 'Unable to retrieve your reports.')
      }

      setReports(Array.isArray(data.reports) ? data.reports : [])
    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Cannot connect to NagarSeva. Check that the backend is running.'
          : err.message || 'Something went wrong while loading reports.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  // Fetch citizen notifications
  const fetchNotifications = useCallback(async () => {
    setNotificationsLoading(true)
    setNotificationError('')

    try {
      const token = getToken()

      if (!token) {
        throw new Error('Please sign in to view notifications.')
      }

      const response = await fetch(
        `${API_URL}/api/citizen/notifications`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to retrieve notifications.'
        )
      }

      setNotifications(
        Array.isArray(data.notifications) ? data.notifications : []
      )
      setUnreadCount(data.unread_count || 0)
    } catch (err) {
      setNotificationError(
        err.message || 'Unable to load notifications.'
      )
    } finally {
      setNotificationsLoading(false)
    }
  }, [])

  // Mark a notification as read
  const markNotificationAsRead = async (notificationId) => {
    setUpdatingNotification(notificationId)

    try {
      const token = getToken()

      if (!token) {
        throw new Error('Please sign in again.')
      }

      const response = await fetch(
        `${API_URL}/api/citizen/notifications/${notificationId}/read`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to mark notification as read.'
        )
      }

      await fetchNotifications()
    } catch (err) {
      setNotificationError(
        err.message || 'Unable to update notification.'
      )
    } finally {
      setUpdatingNotification(null)
    }
  }

  // Fetch status history for a selected report
  const fetchReportHistory = useCallback(async (reportId) => {
    setHistoryLoading(true)
    setHistoryError('')
    setReportHistory([])

    try {
      const token = getToken()

      if (!token) {
        throw new Error('Please sign in again.')
      }

      const response = await fetch(
        `${API_URL}/api/citizen/reports/${reportId}/history`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to retrieve report history.'
        )
      }

      setReportHistory(
        Array.isArray(data.history) ? data.history : []
      )
    } catch (err) {
      setHistoryError(
        err.message || 'Unable to load report history.'
      )
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchReports()
    fetchNotifications()
  }, [fetchReports, fetchNotifications])

  const filteredReports = useMemo(() => {
    const query = search.trim().toLowerCase()

    return reports.filter((report) => {
      const searchableText = [
        report.id,
        report.category,
        report.area,
        report.address,
        report.description,
        report.status,
        report.severity,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      const matchesSearch = !query || searchableText.includes(query)

      const matchesSeverity =
        severityFilter === 'All' ||
        String(report.severity).toLowerCase() ===
          severityFilter.toLowerCase()

      const matchesStatus =
        statusFilter === 'All' ||
        String(report.status).toLowerCase() ===
          statusFilter.toLowerCase()

      return matchesSearch && matchesSeverity && matchesStatus
    })
  }, [reports, search, severityFilter, statusFilter])

  function severityClass(severity) {
    return `report-severity severity-${String(severity).toLowerCase()}`
  }

  function statusClass(status) {
    return `report-status status-${String(status)
      .toLowerCase()
      .replace(/\s+/g, '-')}`
  }

  function openReportDetails(report) {
    setSelectedReport(report)
    fetchReportHistory(report.id)
  }

  function closeReportDetails() {
    setSelectedReport(null)
    setReportHistory([])
    setHistoryError('')
  }

  function resetFilters() {
    setSearch('')
    setSeverityFilter('All')
    setStatusFilter('All')
  }

  return (
    <div className={`app ${darkMode ? 'dark' : 'light'} my-reports-page`}>
      <header className="navbar">
        <Link className="brand" to="/citizen/home" aria-label="NagarSeva home">
          <span className="brand-icon">N</span>
          <span>
            <strong>NagarSeva</strong>
            <small>Bengaluru · Karnataka</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link to="/citizen/home">Home</Link>
          <Link to="/report">Report Issue</Link>
          <Link className="active" to="/my-reports">
            My Reports
          </Link>
        </nav>
      <Link className="login-button" to="/" onClick={()=>{for(const k of ['nagarSevaCitizenToken','nagarSevaCitizenUser']){localStorage.removeItem(k);sessionStorage.removeItem(k)}}}>Logout</Link>
      </header>

      <main className="my-reports-main">
        <section className="my-reports-heading">
          <span className="eyebrow">YOUR CIVIC CONTRIBUTION</span>
          <h1>My Reports</h1>
          <p>
            Search your civic reports, filter by severity and status, and view
            the details recorded in NagarSeva.
          </p>
        </section>

        {/* CITIZEN NOTIFICATIONS */}
        <section
          className="citizen-notifications"
          aria-label="Your notifications"
          style={{
            margin: '24px 0',
            padding: '22px',
            border: '1px solid var(--border-color, #355044)',
            borderRadius: '16px',
            background: 'var(--card-bg, #182820)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '18px',
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>🔔 Notifications</h2>
              <p style={{ margin: '6px 0 0', opacity: 0.75 }}>
                Updates about your civic reports
              </p>
            </div>

            <span
              style={{
                padding: '7px 13px',
                borderRadius: '20px',
                background: unreadCount > 0 ? '#fce7b2' : '#d9f5df',
                color: '#173c2c',
                fontWeight: 700,
                fontSize: '13px',
              }}
            >
              {unreadCount} unread
            </span>
          </div>

          {notificationsLoading && (
            <p role="status">Loading notifications...</p>
          )}

          {!notificationsLoading && notificationError && (
            <div role="alert">
              <p>{notificationError}</p>
              <button
                type="button"
                className="secondary-button"
                onClick={fetchNotifications}
              >
                Try again
              </button>
            </div>
          )}

          {!notificationsLoading &&
            !notificationError &&
            notifications.length === 0 && (
              <div style={{ textAlign: 'center', padding: '22px 10px' }}>
                <div style={{ fontSize: '32px' }}>📭</div>
                <h3>No notifications yet</h3>
                <p style={{ opacity: 0.7 }}>
                  Updates about your submitted reports will appear here.
                </p>
              </div>
            )}

          {!notificationsLoading &&
            notifications.length > 0 && (
              <div style={{ display: 'grid', gap: '12px' }}>
                {notifications.map((notification) => (
                  <article
                    key={notification.id}
                    style={{
                      padding: '16px',
                      borderRadius: '12px',
                      border: notification.is_read
                        ? '1px solid var(--border-color, #355044)'
                        : '1px solid #d9aa48',
                      background: notification.is_read
                        ? 'transparent'
                        : 'rgba(217, 170, 72, 0.08)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <strong>{notification.title}</strong>

                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: notification.is_read
                            ? '#91b5a0'
                            : '#d9aa48',
                        }}
                      >
                        {notification.is_read ? 'READ' : '● UNREAD'}
                      </span>
                    </div>

                    <p style={{ margin: '10px 0' }}>
                      {notification.message}
                    </p>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                      }}
                    >
                      <span style={{ fontSize: '12px', opacity: 0.7 }}>
                        Report #{notification.report_id} ·{' '}
                        {formatDate(notification.created_at)}
                      </span>

                      {!notification.is_read && (
                        <button
                          type="button"
                          className="secondary-button"
                          disabled={
                            updatingNotification === notification.id
                          }
                          onClick={() =>
                            markNotificationAsRead(notification.id)
                          }
                        >
                          {updatingNotification === notification.id
                            ? 'Updating...'
                            : 'Mark as read'}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}

          <div style={{ marginTop: '16px' }}>
            <button
              type="button"
              className="secondary-button"
              onClick={fetchNotifications}
              disabled={notificationsLoading}
            >
              ↻ Refresh notifications
            </button>
          </div>
        </section>

        <section className="reports-summary" aria-live="polite">
          <div className="reports-summary-icon">📋</div>
          <div>
            <span>Total reports submitted</span>
            <strong>{loading ? 'Loading…' : reports.length}</strong>
          </div>
        </section>

        {loading && (
          <div className="reports-state" role="status">
            <span className="loading-spinner" />
            <h2>Loading reports…</h2>
            <p>Fetching your saved civic reports from NagarSeva.</p>
          </div>
        )}

        {!loading && error && (
          <div className="reports-state reports-error" role="alert">
            <span className="state-icon">⚠️</span>
            <h2>Could not load reports</h2>
            <p>{error}</p>

            {error.includes('sign in') && (
              <Link className="signup-button" to="/login">
                Sign in →
              </Link>
            )}

            {error.includes('session has expired') && (
              <Link className="signup-button" to="/login">
                Sign in again →
              </Link>
            )}

            <button
              type="button"
              className="signup-button"
              onClick={fetchReports}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && reports.length === 0 && (
          <div className="reports-state">
            <span className="state-icon">📝</span>
            <h2>No reports found</h2>
            <p>
              You haven't submitted any reports yet. Start by reporting an
              issue in your neighbourhood.
            </p>
            <Link className="signup-button" to="/report">
              Report your first issue →
            </Link>
          </div>
        )}

        {!loading && !error && reports.length > 0 && (
          <>
            <section
              className="reports-toolbar"
              aria-label="Search and filter reports"
            >
              <label className="reports-search">
                <span>Search reports</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search ID, category, locality..."
                />
              </label>

              <label className="reports-filter">
                <span>Severity</span>
                <select
                  value={severityFilter}
                  onChange={(event) => setSeverityFilter(event.target.value)}
                >
                  <option value="All">All severities</option>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </label>

              <label className="reports-filter">
                <span>Status</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                >
                  <option value="All">All statuses</option>
                  {Array.from(
                    new Set(
                      reports.map((report) => report.status).filter(Boolean)
                    )
                  ).map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="secondary-button"
                onClick={resetFilters}
              >
                Reset filters
              </button>
            </section>

            <p className="reports-result-count" aria-live="polite">
              Showing <strong>{filteredReports.length}</strong> of{' '}
              <strong>{reports.length}</strong> reports
            </p>

            {filteredReports.length === 0 ? (
              <div className="reports-state">
                <span className="state-icon">🔎</span>
                <h2>No matching reports</h2>
                <p>Try a different search term or change your filters.</p>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={resetFilters}
                >
                  Clear search and filters
                </button>
              </div>
            ) : (
              <section
                className="reports-list"
                aria-label="Your saved civic reports"
              >
                {filteredReports.map((report) => (
                  <article className="report-list-card" key={report.id}>
                    <div className="report-list-top">
                      <div className="report-list-title">
                        <span className="report-list-icon">📍</span>
                        <div>
                          <span className="report-number">
                            REPORT #{report.id}
                          </span>
                          <h2>{report.category}</h2>
                        </div>
                      </div>

                      <span className={severityClass(report.severity)}>
                        {report.severity}
                      </span>
                    </div>

                    <p className="report-list-description">
                      {report.description}
                    </p>

                    {report.photo_url && (
                      <div style={{ margin: '16px 0' }}>
                        <img
                          src={getPhotoUrl(report.photo_url)}
                          alt={`Photo attached to report ${report.id}`}
                          loading="lazy"
                          style={{
                            display: 'block',
                            width: '100%',
                            maxWidth: '420px',
                            maxHeight: '240px',
                            objectFit: 'cover',
                            borderRadius: '12px',
                          }}
                        />
                        <a
                          href={getPhotoUrl(report.photo_url)}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-block',
                            marginTop: '8px',
                          }}
                        >
                          View full photo ↗
                        </a>
                      </div>
                    )}

                    <div className="report-list-location">
                      <span>📌</span>
                      <span>
                        <strong>{report.area}</strong>
                        {report.address ? ` · ${report.address}` : ''}
                      </span>
                    </div>

                    <div className="report-list-footer">
                      <span className={statusClass(report.status)}>
                        {report.status}
                      </span>
                      <time dateTime={report.created_at}>
                        {formatDate(report.created_at)}
                      </time>
                    </div>

                    <div className="report-card-actions">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => openReportDetails(report)}
                      >
                        View details →
                      </button>
                    </div>
                  </article>
                ))}
              </section>
            )}

            <div className="reports-refresh">
              <button
                type="button"
                className="secondary-button"
                onClick={fetchReports}
                disabled={loading}
              >
                ↻ Refresh reports
              </button>
            </div>
          </>
        )}

        <div className="reports-note">
          <strong>Privacy:</strong> Only reports submitted through your
          account are displayed here.
        </div>
      </main>

      {/* REPORT DETAILS AND STATUS HISTORY */}
      {selectedReport && (
        <div
          className="report-detail-backdrop"
          onClick={closeReportDetails}
        >
          <section
            className="report-detail-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="report-detail-heading">
              <div>
                <span className="report-number">
                  REPORT #{selectedReport.id}
                </span>
                <h2 id="report-detail-title">
                  {selectedReport.category}
                </h2>
              </div>

              <button
                type="button"
                className="detail-close-button"
                onClick={closeReportDetails}
                aria-label="Close report details"
              >
                ✕
              </button>
            </div>

            <div className="report-detail-badges">
              <span className={severityClass(selectedReport.severity)}>
                {selectedReport.severity}
              </span>
              <span className={statusClass(selectedReport.status)}>
                {selectedReport.status}
              </span>
            </div>

            {selectedReport.photo_url && (
              <div style={{ margin: '20px 0' }}>
                <h3>Attached photo</h3>
                <img
                  src={getPhotoUrl(selectedReport.photo_url)}
                  alt={`Photo attached to report ${selectedReport.id}`}
                  style={{
                    display: 'block',
                    width: '100%',
                    maxHeight: '360px',
                    objectFit: 'contain',
                    borderRadius: '12px',
                    marginTop: '10px',
                  }}
                />
                <a
                  href={getPhotoUrl(selectedReport.photo_url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open original photo ↗
                </a>
              </div>
            )}

            <dl className="report-detail-list">
              <div>
                <dt>Locality / Area</dt>
                <dd>{selectedReport.area || 'Not provided'}</dd>
              </div>

              <div>
                <dt>Street or landmark</dt>
                <dd>{selectedReport.address || 'Not provided'}</dd>
              </div>

              <div>
                <dt>Description</dt>
                <dd>{selectedReport.description || 'Not provided'}</dd>
              </div>

              <div>
                <dt>Submitted on</dt>
                <dd>{formatDate(selectedReport.created_at)}</dd>
              </div>
            </dl>

            {/* STATUS HISTORY TIMELINE */}
            <section
              style={{
                margin: '24px 0',
                padding: '18px',
                border: '1px solid var(--border-color, #355044)',
                borderRadius: '12px',
              }}
            >
              <h3 style={{ marginTop: 0 }}>📜 Status History</h3>

              {historyLoading && (
                <p role="status">Loading status history...</p>
              )}

              {historyError && (
                <p role="alert">{historyError}</p>
              )}

              {!historyLoading &&
                !historyError &&
                reportHistory.length === 0 && (
                  <p style={{ opacity: 0.7 }}>
                    No status changes have been recorded yet.
                  </p>
                )}

              {!historyLoading &&
                reportHistory.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px 0',
                      borderBottom: '1px solid var(--border-color, #355044)',
                    }}
                  >
                    <strong>
                      {item.old_status || 'Initial status'} →{' '}
                      {item.new_status}
                    </strong>

                    <p style={{ margin: '6px 0', opacity: 0.75 }}>
                      {item.remarks || 'Status updated'}
                    </p>

                    <small style={{ opacity: 0.7 }}>
                      {formatDate(item.created_at)}
                    </small>
                  </div>
                ))}
            </section>

            <button
              type="button"
              className="signup-button"
              onClick={closeReportDetails}
            >
              Close details
            </button>
          </section>
        </div>
      )}
    </div>
  )
}

export default MyReports
