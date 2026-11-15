
import { useState } from 'react'
import { Link } from 'react-router-dom'
import '../App.css'

const API_URL = 'http://127.0.0.1:8000'

const issueCategories = [
  'Garbage and Waste',
  'Potholes and Damaged Roads',
  'Streetlights',
  'Water Leakage',
  'Drainage and Sewage',
  'Public Spaces and Parks',
  'Other Civic Issue',
]

function ReportIssue() {
  const [darkMode] = useState(
    () => localStorage.getItem('nagarSeva-theme') === 'dark'
  )

  const [form, setForm] = useState({
    category: '',
    description: '',
    severity: 'Medium',
    area: '',
    address: '',
  })

  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [savedReport, setSavedReport] = useState(null)
  const [loading, setLoading] = useState(false)

  function updateField(event) {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))

    setError('')
    setSuccess('')
    setSavedReport(null)
  }

  function handlePhoto(event) {
    const selected = event.target.files?.[0]

    setError('')
    setSuccess('')
    setSavedReport(null)

    if (!selected) {
      setPhoto(null)
      return
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']

    if (!allowedTypes.includes(selected.type)) {
      setPhoto(null)
      setError('Please select a JPG, PNG, or WebP image.')
      event.target.value = ''
      return
    }

    if (selected.size > 5 * 1024 * 1024) {
      setPhoto(null)
      setError('Please select an image smaller than 5 MB.')
      event.target.value = ''
      return
    }

    setPhoto(selected)
  }

  async function handleSubmit(event) {
    event.preventDefault()

    setError('')
    setSuccess('')
    setSavedReport(null)

    if (
      !form.category ||
      !form.area.trim() ||
      !form.description.trim()
    ) {
      setError('Please complete the required fields before continuing.')
      return
    }

    if (form.description.trim().length < 10) {
      setError('Please describe the issue in at least 10 characters.')
      return
    }

    const token = sessionStorage.getItem('nagarSevaCitizenToken')

    if (!token) {
      setError('Please sign in before submitting a report.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/api/reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          category: form.category,
          severity: form.severity,
          area: form.area.trim(),
          address: form.address.trim(),
          description: form.description.trim(),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        const detail = Array.isArray(data.detail)
          ? data.detail.map((item) => item.msg).join(', ')
          : data.detail

        throw new Error(detail || 'The report could not be saved.')
      }

      if (data.saved !== true || !data.report?.id) {
        throw new Error(
          'The server did not confirm that the report was saved.'
        )
      }

      setSavedReport(data.report)
      setSuccess(`Report #${data.report.id} saved successfully!`)
    } catch (err) {
      setError(
        err.message === 'Failed to fetch'
          ? 'Could not reach the backend. Check that FastAPI is running on port 8000.'
          : err.message || 'Something went wrong. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  function clearForm() {
    setForm({
      category: '',
      description: '',
      severity: 'Medium',
      area: '',
      address: '',
    })

    setPhoto(null)
    setError('')
    setSuccess('')
    setSavedReport(null)

    const photoInput = document.getElementById('issue-photo')

    if (photoInput) {
      photoInput.value = ''
    }
  }

  return (
    <div className={`app ${darkMode ? 'dark' : 'light'} report-page`}>
      <header className="navbar">
        <Link className="brand" to="/" aria-label="NagarSeva home">
          <span className="brand-icon">🌿</span>
          <span>
            <strong>NagarSeva</strong>
            <small>Bengaluru · Karnataka</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link to="/">Home</Link>
          <Link className="active" to="/report">
            Report Issue
          </Link>
          <Link to="/my-reports">My Reports</Link>
        </nav>
      </header>

      <main className="report-main">
        <section className="report-heading">
          <span className="eyebrow">YOUR CITY, YOUR VOICE</span>
          <h1>Report a civic issue</h1>
          <p>
            Help improve your neighbourhood by sharing an issue that needs
            attention. Please provide accurate details.
          </p>
        </section>

        <form className="report-card" onSubmit={handleSubmit}>
          <div className="report-card-heading">
            <span className="report-heading-icon">📍</span>
            <div>
              <h2>Issue details</h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <div className="report-form-grid">
            <label className="form-field">
              <span>Issue category *</span>
              <select
                name="category"
                value={form.category}
                onChange={updateField}
                required
                disabled={loading}
              >
                <option value="">Select an issue category</option>
                {issueCategories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Severity *</span>
              <select
                name="severity"
                value={form.severity}
                onChange={updateField}
                required
                disabled={loading}
              >
                <option value="Low">Low — Minor issue</option>
                <option value="Medium">Medium — Needs attention</option>
                <option value="High">High — Urgent attention</option>
                <option value="Critical">
                  Critical — Immediate concern
                </option>
              </select>
            </label>

            <label className="form-field">
              <span>City *</span>
              <input value="Bengaluru" readOnly />
            </label>

            <label className="form-field">
              <span>State</span>
              <input value="Karnataka" readOnly />
            </label>

            <label className="form-field full-width">
              <span>Locality / Area *</span>
              <input
                name="area"
                value={form.area}
                onChange={updateField}
                placeholder="e.g. Indiranagar, Jayanagar, Whitefield"
                maxLength={150}
                required
                disabled={loading}
              />
            </label>

            <label className="form-field full-width">
              <span>Street or landmark (optional)</span>
              <input
                name="address"
                value={form.address}
                onChange={updateField}
                placeholder="Enter a nearby street or landmark"
                maxLength={250}
                disabled={loading}
              />
            </label>

            <label className="form-field full-width">
              <span>Describe the issue *</span>
              <textarea
                name="description"
                value={form.description}
                onChange={updateField}
                placeholder="Describe what happened and where the issue is located..."
                rows={5}
                minLength={10}
                maxLength={1000}
                required
                disabled={loading}
              />
              <small className="field-hint">
                {form.description.length}/1000 characters
              </small>
            </label>

            <div className="form-field full-width">
              <span>Upload a photo (optional)</span>
              <label className="upload-area" htmlFor="issue-photo">
                <span className="upload-icon">📷</span>
                <strong>
                  {photo ? photo.name : 'Choose a photo of the issue'}
                </strong>
                <small>JPG, PNG or WebP · Maximum 5 MB</small>
                <input
                  id="issue-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhoto}
                  disabled={loading}
                />
              </label>
            </div>
          </div>

          <p className="form-disclaimer">
            Reports are saved to the NagarSeva database after successful
            submission. Photo storage is not implemented yet.
          </p>

          {error && (
            <p className="form-message error-message" role="alert">
              {error}
            </p>
          )}

          {success && (
            <p className="form-message success-message" role="status">
              {success}
              {savedReport && <> Status: {savedReport.status}.</>}
            </p>
          )}

          {savedReport && (
            <div className="form-message success-message">
              <strong>Saved report details</strong>
              <p>Report ID: #{savedReport.id}</p>
              <p>Category: {savedReport.category}</p>
              <p>Locality: {savedReport.area}</p>
              <p>Status: {savedReport.status}</p>
              <p>
                Created: {new Date(savedReport.created_at).toLocaleString()}
              </p>
              <Link className="text-link" to="/my-reports">
                View My Reports →
              </Link>
            </div>
          )}

          <div className="report-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={clearForm}
              disabled={loading}
            >
              Clear form
            </button>

            <button
              type="submit"
              className="signup-button"
              disabled={loading}
            >
              {loading ? 'Saving report…' : 'Review report →'}
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}

export default ReportIssue
