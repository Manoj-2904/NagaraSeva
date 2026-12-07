
import { useState } from 'react'
import { Link } from 'react-router-dom'
import '../App.css'

const API_URL = 'http://127.0.0.1:8000'

function TrackIssue() {
  const [reportId, setReportId] = useState('')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [darkMode] = useState(
    () => localStorage.getItem('nagarSeva-theme') === 'dark'
  )

  async function handleTrack(event) {
    event.preventDefault()

    const id = reportId.trim()

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      setError('Please enter a valid report ID.')
      setReport(null)
      return
    }

    // Read the persistent citizen token.
    let token = localStorage.getItem('nagarSevaCitizenToken')

    // Migrate an older session token if one exists.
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
      setError('Please sign in to track your reports.')
      setReport(null)
      return
    }

    setLoading(true)
    setError('')
    setReport(null)

    try {
      const response = await fetch(
        `${API_URL}/api/citizen/reports/${encodeURIComponent(id)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (response.status === 401) {
        localStorage.removeItem('nagarSevaCitizenToken')
        localStorage.removeItem('nagarSevaCitizenUser')

        throw new Error('Your session has expired. Please sign in again.')
      }

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to retrieve this report.'
        )
      }

      setReport(data.report)
    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Cannot connect to NagarSeva. Check that the backend is running.'
          : err.message || 'Something went wrong.'
      )
    } finally {
      setLoading(false)
    }
  }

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

  function statusClass(status) {
    return `report-status status-${String(status)
      .toLowerCase()
      .replace(/\s+/g, '-')}`
  }

  return (
    <div className={`app ${darkMode ? 'dark' : 'light'} my-reports-page`}>
      <header className="navbar">
        <Link className="brand" to="/citizen/home" aria-label="NagarSeva home">
          <span className="brand-icon">🏙️</span>
          <span>
            <strong>NagarSeva</strong>
            <small>Bengaluru · Karnataka</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link to="/citizen/home">Home</Link>
          <Link to="/report">Report Issue</Link>
          <Link to="/my-reports">My Reports</Link>
          <Link className="active" to="/track-issue">
            Track Issue
          </Link>
        </nav>
      <Link className="login-button" to="/" onClick={()=>{for(const k of ['nagarSevaCitizenToken','nagarSevaCitizenUser']){localStorage.removeItem(k);sessionStorage.removeItem(k)}}}>Logout</Link>
      </header>

      <main className="my-reports-main">
        <section className="my-reports-heading">
          <span className="eyebrow">REPORT STATUS</span>
          <h1>Track Your Issue</h1>
          <p>
            Enter your report ID to view the details and current
            recorded status of your civic complaint.
          </p>
        </section>

        <section className="reports-toolbar">
          <form onSubmit={handleTrack} className="reports-search">
            <label htmlFor="report-id">Report ID</label>
            <input
              id="report-id"
              type="number"
              min="1"
              step="1"
              value={reportId}
              onChange={(event) => setReportId(event.target.value)}
              placeholder="Example: 1"
              required
            />

            <button
              type="submit"
              className="signup-button"
              disabled={loading}
            >
              {loading ? 'Searching…' : 'Track Report →'}
            </button>
          </form>
        </section>

        {loading && (
          <div className="reports-state" role="status">
            <span className="loading-spinner" />
            <h2>Finding your report…</h2>
          </div>
        )}

        {!loading && error && (
          <div className="reports-state reports-error" role="alert">
            <span className="state-icon">⚠️</span>
            <h2>Unable to track report</h2>
            <p>{error}</p>

            {(error.includes('sign in') ||
              error.includes('session has expired')) && (
              <Link className="signup-button" to="/login">
                Sign in →
              </Link>
            )}
          </div>
        )}

        {!loading && report && (
          <section className="reports-list" aria-live="polite">
            <article className="report-list-card">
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

                <span className={statusClass(report.status)}>
                  {report.status}
                </span>
              </div>

              <p className="report-list-description">
                {report.description}
              </p>

              <div className="report-list-location">
                📌 {report.area}
                {report.address ? ` · ${report.address}` : ''}
              </div>

              <div className="report-detail-list">
                <div>
                  <strong>Department</strong>
                  <p>
                    {report.department_name || 'Not yet assigned'}
                  </p>
                </div>

                <div>
                  <strong>Severity</strong>
                  <p>{report.severity}</p>
                </div>

                <div>
                  <strong>Current recorded status</strong>
                  <p>{report.status}</p>
                </div>

                <div>
                  <strong>Submitted on</strong>
                  <p>{formatDate(report.created_at)}</p>
                </div>
              </div>
            </article>
          </section>
        )}

        <div className="reports-note">
          <strong>Note:</strong> Your report status is updated by the
          concerned authorities. Track your report anytime to view
          the latest recorded status and assigned department.
        </div>
      </main>
    </div>
  )
}

export default TrackIssue
