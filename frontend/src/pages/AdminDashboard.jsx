
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const API_URL = 'http://127.0.0.1:8000'

function getPhotoUrl(photoUrl) {
  if (!photoUrl) return null

  return photoUrl.startsWith('http')
    ? photoUrl
    : `${API_URL}${photoUrl}`
}

function AdminDashboard() {
  const navigate = useNavigate()

  const [admin, setAdmin] = useState(null)
  const [reports, setReports] = useState([])
  const [departments, setDepartments] = useState([])
  const [assigningId, setAssigningId] = useState(null)
  const [departmentMessage, setDepartmentMessage] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState(null)
  const [updateMessage, setUpdateMessage] = useState('')
  const [activePage, setActivePage] = useState('Overview')

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [severityFilter, setSeverityFilter] = useState('All')

  const [selectedReport, setSelectedReport] = useState(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [detailsError, setDetailsError] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('nagarSevaAdminToken')

    if (!token) {
      navigate('/admin/login', { replace: true })
      return
    }

    const loadDashboard = async () => {
      try {
        const headers = {
          Authorization: `Bearer ${token}`,
        }

        const adminResponse = await fetch(
          `${API_URL}/api/admin/me`,
          { headers }
        )

        if (!adminResponse.ok) {
          throw new Error('Session expired. Please log in again.')
        }

        setAdmin(await adminResponse.json())

        const reportsResponse = await fetch(
          `${API_URL}/api/reports`,
          { headers }
        )

        if (!reportsResponse.ok) {
          throw new Error('Unable to load civic reports.')
        }

        const reportsData = await reportsResponse.json()

        setReports(
          Array.isArray(reportsData.reports)
            ? reportsData.reports
            : []
        )

        const departmentsResponse = await fetch(
          `${API_URL}/api/admin/departments`,
          { headers }
        )

        if (departmentsResponse.ok) {
          const departmentsData = await departmentsResponse.json()

          setDepartments(
            Array.isArray(departmentsData.departments)
              ? departmentsData.departments.filter(
                  (department) => department.is_active
                )
              : []
          )
        }
      } catch (err) {
        setError(err.message)

        if (
          err.message.includes('Session expired') ||
          err.message.includes('Failed to fetch')
        ) {
          localStorage.removeItem('nagarSevaAdminToken')
          navigate('/admin/login', { replace: true })
        }
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [navigate])

  const handleLogout = () => {
    localStorage.removeItem('nagarSevaAdminToken')
    navigate('/admin/login', { replace: true })
  }

  const handleViewDetails = async (reportId) => {
    setSelectedReport(null)
    setDetailsError('')
    setDepartmentMessage('')
    setDetailsLoading(true)

    const token = localStorage.getItem('nagarSevaAdminToken')

    if (!token) {
      setDetailsLoading(false)
      navigate('/admin/login', { replace: true })
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/api/reports/${reportId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (response.status === 401) {
        localStorage.removeItem('nagarSevaAdminToken')
        navigate('/admin/login', { replace: true })
        return
      }

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to load report details.')
      }

      setSelectedReport(data.report)
    } catch (err) {
      setDetailsError(err.message)
    } finally {
      setDetailsLoading(false)
    }
  }

  const handleStatusChange = async (reportId, newStatus) => {
    const token = localStorage.getItem('nagarSevaAdminToken')

    if (!token) {
      navigate('/admin/login', { replace: true })
      return
    }

    setUpdatingId(reportId)
    setUpdateMessage('')

    try {
      const response = await fetch(
        `${API_URL}/api/admin/reports/${reportId}/status`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      )

      const data = await response.json()

      if (response.status === 401) {
        localStorage.removeItem('nagarSevaAdminToken')
        navigate('/admin/login', { replace: true })
        return
      }

      if (!response.ok) {
        throw new Error(data.detail || 'Status update failed.')
      }

      setReports((previousReports) =>
        previousReports.map((report) =>
          report.id === reportId
            ? { ...report, status: data.report.status }
            : report
        )
      )

      setSelectedReport((previousReport) =>
        previousReport?.id === reportId
          ? { ...previousReport, status: data.report.status }
          : previousReport
      )

      setUpdateMessage(`Report #${reportId} updated successfully.`)
    } catch (err) {
      setUpdateMessage(err.message)
    } finally {
      setUpdatingId(null)
    }
  }

  // Assign a report to a department
  const handleDepartmentChange = async (reportId, departmentId) => {
    const token = localStorage.getItem('nagarSevaAdminToken')

    if (!token) {
      navigate('/admin/login', { replace: true })
      return
    }

    if (!departmentId) return

    setAssigningId(reportId)
    setDepartmentMessage('')

    try {
      const response = await fetch(
        `${API_URL}/api/admin/reports/${reportId}/department`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            department_id: Number(departmentId),
          }),
        }
      )

      const data = await response.json()

      if (response.status === 401) {
        localStorage.removeItem('nagarSevaAdminToken')
        navigate('/admin/login', { replace: true })
        return
      }

      if (!response.ok) {
        throw new Error(
          data.detail || 'Department assignment failed.'
        )
      }

      const updatedReport = data.report

      setReports((previousReports) =>
        previousReports.map((report) =>
          report.id === reportId
            ? {
                ...report,
                department_id: updatedReport.department_id,
                department_name: updatedReport.department_name,
              }
            : report
        )
      )

      setSelectedReport((previousReport) =>
        previousReport?.id === reportId
          ? {
              ...previousReport,
              department_id: updatedReport.department_id,
              department_name: updatedReport.department_name,
            }
          : previousReport
      )

      setDepartmentMessage(
        `Report #${reportId} assigned to ${updatedReport.department_name}.`
      )
    } catch (err) {
      setDepartmentMessage(
        err.message || 'Department assignment failed.'
      )
    } finally {
      setAssigningId(null)
    }
  }

  const pending = reports.filter(
    (report) => report.status?.toLowerCase() === 'submitted'
  ).length

  const inProgress = reports.filter(
    (report) => report.status?.toLowerCase() === 'in progress'
  ).length

  const resolved = reports.filter(
    (report) => report.status?.toLowerCase() === 'resolved'
  ).length

  const filteredReports = reports.filter((report) => {
    const search = searchTerm.toLowerCase().trim()

    const matchesSearch =
      String(report.id).includes(search) ||
      report.category?.toLowerCase().includes(search) ||
      report.area?.toLowerCase().includes(search)

    const matchesStatus =
      statusFilter === 'All' || report.status === statusFilter

    const matchesSeverity =
      severityFilter === 'All' || report.severity === severityFilter

    return matchesSearch && matchesStatus && matchesSeverity
  })

  if (loading) {
    return (
      <div className="admin-dashboard-loading">
        Loading dashboard...
      </div>
    )
  }

  if (error) {
    return (
      <div className="admin-dashboard-loading">
        <p>{error}</p>
        <button onClick={handleLogout}>Return to Login</button>
      </div>
    )
  }

  const navigationItems = [
    { name: 'Overview', icon: '◫' },
    { name: 'All Reports', icon: '▤' },
  ]

  return (
    <div className="admin-dashboard">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <div className="admin-brand-icon">N</div>
          <div>
            <h2>NagarSeva</h2>
            <span>ADMIN PORTAL</span>
          </div>
        </div>

        <div className="admin-sidebar-label">MAIN MENU</div>

        <nav className="admin-sidebar-nav">
          {navigationItems.map((item) => (
            <button
              key={item.name}
              className={activePage === item.name ? 'active' : ''}
              onClick={() => setActivePage(item.name)}
            >
              <span className="admin-nav-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <div className="admin-profile">
            <div className="admin-avatar">
              {(admin?.username || 'A').charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{admin?.username || 'Admin'}</strong>
              <span>Administrator</span>
            </div>
          </div>

          <button
            className="admin-logout-button"
            onClick={handleLogout}
          >
            ↪ <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-header">
          <div>
            <span className="admin-breadcrumb">
              NagarSeva / Admin
            </span>
            <h1>{activePage}</h1>
          </div>

          <div className="admin-header-right">
            <span>Welcome, {admin?.username || 'Admin'}</span>
            <div className="admin-header-avatar">
              {(admin?.username || 'A').charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="admin-content">
          <section className="admin-welcome">
            <h2>
              {activePage === 'Overview'
                ? 'Dashboard Overview'
                : 'All Civic Reports'}
            </h2>
            <p>
              Monitor and manage citizen-reported issues across
              the community.
            </p>
          </section>

          {activePage === 'Overview' && (
            <section className="admin-stats">
              <div className="admin-stat-card">
                <h3>Total Reports</h3>
                <p>{reports.length}</p>
              </div>

              <div className="admin-stat-card">
                <h3>Pending</h3>
                <p>{pending}</p>
              </div>

              <div className="admin-stat-card">
                <h3>In Progress</h3>
                <p>{inProgress}</p>
              </div>

              <div className="admin-stat-card">
                <h3>Resolved</h3>
                <p>{resolved}</p>
              </div>
            </section>
          )}

          <section className="admin-reports">
            <h2>
              {activePage === 'Overview'
                ? 'Recent Civic Reports'
                : 'All Civic Reports'}
            </h2>

            <div className="admin-report-filters">
              <input
                type="text"
                placeholder="Search by ID, category or area..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="admin-search-input"
              />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="admin-filter-select"
              >
                <option value="All">All Statuses</option>
                <option value="Submitted">Submitted</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="admin-filter-select"
              >
                <option value="All">All Severities</option>
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>

              <button
                className="admin-reset-button"
                onClick={() => {
                  setSearchTerm('')
                  setStatusFilter('All')
                  setSeverityFilter('All')
                }}
              >
                Reset
              </button>
            </div>

            <p className="admin-result-count">
              Showing {filteredReports.length} of {reports.length} reports
            </p>

            {updateMessage && (
              <p className="admin-update-message" role="status">
                {updateMessage}
              </p>
            )}

            {filteredReports.length === 0 ? (
              <p>No matching reports found.</p>
            ) : (
              <div className="admin-table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Category</th>
                      <th>Area</th>
                      <th>Severity</th>
                      <th>Department</th>
                      <th>Photo</th>
                      <th>Status</th>
                      <th>Update Status</th>
                      <th>Details</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredReports.map((report) => (
                      <tr key={report.id}>
                        <td>#{report.id}</td>
                        <td>{report.category}</td>
                        <td>{report.area}</td>
                        <td>{report.severity}</td>
                        <td>
                          {report.department_name || 'Unassigned'}
                        </td>

                        <td>
                          {report.photo_url ? (
                            <a
                              href={getPhotoUrl(report.photo_url)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <img
                                src={getPhotoUrl(report.photo_url)}
                                alt={`Report ${report.id}`}
                                loading="lazy"
                                style={{
                                  width: '65px',
                                  height: '55px',
                                  objectFit: 'cover',
                                  borderRadius: '8px',
                                }}
                              />
                            </a>
                          ) : (
                            <span>No photo</span>
                          )}
                        </td>

                        <td>{report.status}</td>

                        <td>
                          <select
                            className="admin-status-select"
                            value={report.status}
                            disabled={updatingId === report.id}
                            onChange={(e) =>
                              handleStatusChange(
                                report.id,
                                e.target.value
                              )
                            }
                          >
                            <option value="Submitted">Submitted</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Resolved">Resolved</option>
                          </select>

                          {updatingId === report.id && (
                            <small>Updating...</small>
                          )}
                        </td>

                        <td>
                          <button
                            className="admin-view-button"
                            onClick={() => handleViewDetails(report.id)}
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Report Details Popup */}
      {(detailsLoading || detailsError || selectedReport) && (
        <div
          className="admin-modal-overlay"
          onClick={() => {
            setSelectedReport(null)
            setDetailsError('')
            setDepartmentMessage('')
          }}
        >
          <div
            className="admin-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-details-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <div>
                <span>REPORT INFORMATION</span>
                <h2 id="report-details-title">Report Details</h2>
              </div>

              <button
                className="admin-modal-close"
                onClick={() => {
                  setSelectedReport(null)
                  setDetailsError('')
                  setDepartmentMessage('')
                }}
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            {detailsLoading && (
              <p className="admin-details-message">
                Loading report details...
              </p>
            )}

            {detailsError && (
              <p className="admin-details-error">{detailsError}</p>
            )}

            {selectedReport && (
              <div className="admin-details-body">
                <div className="admin-details-id">
                  Report #{selectedReport.id}
                </div>

                {/* Uploaded report photo */}
                {selectedReport.photo_url && (
                  <div
                    className="admin-detail-item"
                    style={{ marginBottom: '20px' }}
                  >
                    <span>Uploaded Complaint Photo</span>

                    <img
                      src={getPhotoUrl(selectedReport.photo_url)}
                      alt={`Evidence for report ${selectedReport.id}`}
                      style={{
                        display: 'block',
                        width: '100%',
                        maxHeight: '320px',
                        objectFit: 'contain',
                        borderRadius: '12px',
                        marginTop: '12px',
                      }}
                    />

                    <a
                      href={getPhotoUrl(selectedReport.photo_url)}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-block',
                        marginTop: '10px',
                      }}
                    >
                      Open original photo ↗
                    </a>
                  </div>
                )}

                {/* Department assignment */}
                <div
                  className="admin-detail-item"
                  style={{ marginBottom: '20px' }}
                >
                  <span>Assigned Department</span>

                  <strong
                    style={{
                      display: 'block',
                      marginBottom: '12px',
                    }}
                  >
                    {selectedReport.department_name ||
                      'Not yet assigned'}
                  </strong>

                  <select
                    className="admin-filter-select"
                    style={{
                      width: '100%',
                      maxWidth: '420px',
                    }}
                    value={selectedReport.department_id || ''}
                    disabled={
                      assigningId === selectedReport.id ||
                      departments.length === 0
                    }
                    onChange={(event) =>
                      handleDepartmentChange(
                        selectedReport.id,
                        event.target.value
                      )
                    }
                  >
                    <option value="" disabled>
                      {departments.length === 0
                        ? 'No active departments available'
                        : 'Select a department'}
                    </option>

                    {departments.map((department) => (
                      <option
                        key={department.id}
                        value={department.id}
                      >
                        {department.name}
                      </option>
                    ))}
                  </select>

                  {assigningId === selectedReport.id && (
                    <small
                      style={{
                        display: 'block',
                        marginTop: '8px',
                      }}
                    >
                      Saving department assignment...
                    </small>
                  )}

                  {departmentMessage && (
                    <p
                      className="admin-update-message"
                      role="status"
                    >
                      {departmentMessage}
                    </p>
                  )}
                </div>

                <div className="admin-details-grid">
                  <div className="admin-detail-item">
                    <span>Category</span>
                    <strong>{selectedReport.category}</strong>
                  </div>

                  <div className="admin-detail-item">
                    <span>Severity</span>
                    <strong>{selectedReport.severity}</strong>
                  </div>

                  <div className="admin-detail-item">
                    <span>Current Status</span>
                    <strong>{selectedReport.status}</strong>
                  </div>

                  <div className="admin-detail-item">
                    <span>Area</span>
                    <strong>
                      {selectedReport.area || 'Not provided'}
                    </strong>
                  </div>

                  <div className="admin-detail-item">
                    <span>Address</span>
                    <strong>
                      {selectedReport.address?.trim() ||
                        'Not provided'}
                    </strong>
                  </div>

                  <div className="admin-detail-item">
                    <span>Submitted On</span>
                    <strong>
                      {selectedReport.created_at
                        ? new Date(
                            selectedReport.created_at
                          ).toLocaleString()
                        : 'Not available'}
                    </strong>
                  </div>
                </div>

                <div className="admin-description">
                  <span>Issue Description</span>
                  <p>
                    {selectedReport.description ||
                      'No description provided.'}
                  </p>
                </div>
              </div>
            )}

            <div className="admin-modal-footer">
              <button
                onClick={() => {
                  setSelectedReport(null)
                  setDetailsError('')
                  setDepartmentMessage('')
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminDashboard
