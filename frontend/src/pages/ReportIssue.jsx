import ComplaintMap from './ComplaintMap'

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

const allowedSeverities = ['Low', 'Medium', 'High', 'Critical']

function getFriendlyError(data) {
  if (!data) {
    return 'Something went wrong. Please try again.'
  }

  if (Array.isArray(data.detail)) {
    const errors = data.detail

    if (errors.some((item) => item.loc?.includes('category'))) {
      return 'Please select a valid complaint category.'
    }

    if (errors.some((item) => item.loc?.includes('severity'))) {
      return 'Please choose a valid severity level.'
    }

    if (errors.some((item) => item.loc?.includes('area'))) {
      return 'Please enter a valid locality or area.'
    }

    if (errors.some((item) => item.loc?.includes('description'))) {
      return 'Description must contain between 10 and 1000 characters.'
    }

    return 'Some information is invalid. Please check the form and try again.'
  }

  if (typeof data.detail === 'string') {
    return data.detail
  }

  return 'The report could not be saved. Please try again.'
}

function getCitizenToken() {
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

  return token
}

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

  const [point, setPoint] = useState(null)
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

    const category = form.category.trim()
    const severity = form.severity
    const area = form.area.trim()
    const address = form.address.trim()
    const description = form.description.trim()

    // Category validation
    if (!category) {
      setError('Please select a complaint category.')
      return
    }

    if (!issueCategories.includes(category)) {
      setError('Please select a valid complaint category.')
      return
    }

    // Severity validation
    if (!allowedSeverities.includes(severity)) {
      setError('Please choose a valid severity level.')
      return
    }

    // Area validation
    if (!area) {
      setError('Please enter your locality or area.')
      return
    }

    if (area.length > 150) {
      setError('Locality or area must not exceed 150 characters.')
      return
    }

    // Address validation
    if (address.length > 250) {
      setError('Street or landmark must not exceed 250 characters.')
      return
    }

    // Description validation
    if (description.length < 10) {
      setError('Please describe the issue in at least 10 characters.')
      return
    }

    if (description.length > 1000) {
      setError('Description must not exceed 1000 characters.')
      return
    }

    // Citizen authentication
    const token = getCitizenToken()

    if (!token) {
      setError('Please sign in before submitting a report.')
      return
    }

    // Prepare multipart form data
    const formData = new FormData()

    formData.append('category', category)
    formData.append('severity', severity)
    formData.append('area', area)
    formData.append('address', address)
    formData.append('description', description)
    if (point) { formData.append('latitude', String(point.latitude)); formData.append('longitude', String(point.longitude)) }

    if (photo) {
      formData.append('photo', photo)
    }

    setLoading(true)

    try {
      const response = await fetch(`${API_URL}/api/reports`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      })

      let data

      try {
        data = await response.json()
      } catch {
        throw new Error(
          'The server returned an invalid response. Please try again.'
        )
      }

      if (response.status === 401) {
        localStorage.removeItem('nagarSevaCitizenToken')
        localStorage.removeItem('nagarSevaCitizenUser')
        sessionStorage.removeItem('nagarSevaCitizenToken')
        sessionStorage.removeItem('nagarSevaCitizenUser')

        throw new Error(
          'Your session has expired. Please sign in again.'
        )
      }

      if (response.status === 403) {
        throw new Error(
          'Your account cannot submit reports. Please contact the administrator.'
        )
      }

      if (!response.ok) {
        throw new Error(getFriendlyError(data))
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
          ? 'Could not reach NagarSeva. Check that the backend is running.'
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
        <Link className="brand" to="/citizen/home" aria-label="NagarSeva home">
          <span className="brand-icon">N</span>
          <span>
            <strong>NagarSeva</strong>
            <small>Bengaluru · Karnataka</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link to="/citizen/home">Home</Link>
          <Link className="active" to="/report">
            Report Issue
          </Link>
          <Link to="/my-reports">My Reports</Link>
        </nav>
      <Link className="login-button" to="/" onClick={()=>{for(const k of ['nagarSevaCitizenToken','nagarSevaCitizenUser']){localStorage.removeItem(k);sessionStorage.removeItem(k)}}}>Logout</Link>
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

        <form
          className="report-card"
          onSubmit={handleSubmit}
          noValidate
        >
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
                disabled={loading}
              />
            </label>

            <div className="form-field full-width"><ComplaintMap area={form.area} point={point} onPick={setPoint}/></div>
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
                maxLength={1000}
                disabled={loading}
              />
              <small className="field-hint">
                {form.description.length}/1000 characters (minimum 10)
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
            Your report and attached photo will be saved after successful
            submission.
          </p>

          {error && (
            <p className="form-message error-message" role="alert">
              {error}
              {(error.includes('sign in') ||
                error.includes('session has expired')) && (
                <>
                  {' '}
                  <Link to="/login">Sign in here →</Link>
                </>
              )}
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

              {savedReport.photo_url && (
                <p>
                  <a
                    href={`${API_URL}${savedReport.photo_url}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View uploaded photo
                  </a>
                </p>
              )}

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
