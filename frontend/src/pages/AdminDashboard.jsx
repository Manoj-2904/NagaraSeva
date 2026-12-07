import ComplaintMap from './ComplaintMap'

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

const API_URL = 'http://127.0.0.1:8000'

function getPhotoUrl(photoUrl) {
  if (!photoUrl) return null

  return photoUrl.startsWith('http')
    ? photoUrl
    : `${API_URL}${photoUrl}`
}

function getSlaStatus(report, now) {
  if (report.status?.trim().toLowerCase() === 'resolved') return 'Resolved'
  if (!report.sla_deadline) return 'Not Set'
  const deadline = Date.parse(report.sla_deadline)
  if (!Number.isFinite(deadline)) return 'Not Set'
  if (now > deadline) return 'Overdue'
  if (now >= deadline - 12 * 60 * 60 * 1000) return 'Due Soon'
  return 'On Track'
}

function SlaBadge({ status }) {
  const colors = {
    Overdue: ['#fee2e2', '#991b1b'],
    'Due Soon': ['#fef3c7', '#92400e'],
    'On Track': ['#dcfce7', '#166534'],
    Resolved: ['#dbeafe', '#1e40af'],
    'Not Set': ['#e5e7eb', '#374151'],
  }
  const [background, color] = colors[status] || colors['Not Set']
  return <span style={{ background, color, padding: '5px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{status}</span>
}

function formatDeadline(value) {
  return value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
    : 'Not set'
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
  const [collapsed, setCollapsed] = useState(false)
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('nagarSeva-theme') === 'dark')

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [slaFilter, setSlaFilter] = useState('All')
  const [now, setNow] = useState(Date.now)
  const [escalationReasons, setEscalationReasons] = useState({})
  const [escalatingId, setEscalatingId] = useState(null)
  const [escalationMessage, setEscalationMessage] = useState('')

  const handleEscalate = async (report) => {
    const reason = (escalationReasons[report.id] || '').trim()
    if (reason.length < 5 || reason.length > 500) {
      setEscalationMessage('Enter a reason between 5 and 500 characters.')
      return
    }
    const token = localStorage.getItem('nagarSevaAdminToken')
    if (!token) { navigate('/admin/login', { replace: true }); return }
    setEscalatingId(report.id)
    setEscalationMessage('')
    try {
      const response = await fetch(`${API_URL}/api/admin/reports/${report.id}/escalate`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ level: Number(report.escalation_level || 0) + 1, reason })
      })
      const data = await response.json()
      if (response.status === 401) {
        localStorage.removeItem('nagarSevaAdminToken')
        navigate('/admin/login', { replace: true })
        return
      }
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Escalation failed.')
      setReports(previous => previous.map(r => r.id === report.id ? { ...r, ...data.report } : r))
      setSelectedReport(previous => previous?.id === report.id ? { ...previous, ...data.report } : previous)
      setEscalationReasons(previous => ({ ...previous, [report.id]: '' }))
      setEscalationMessage(`Report #${report.id} escalated successfully.`)
    } catch (err) {
      setEscalationMessage(err.message)
    } finally {
      setEscalatingId(null)
    }
  }

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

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
    navigate('/', { replace: true })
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

      setSelectedReport({ ...reports.find(r => r.id === reportId), ...data.report })
    } catch (err) {
      setDetailsError(err.message)
    } finally {
      setDetailsLoading(false)
    }
  }

  const [proofMessage,setProofMessage]=useState('')
  const [proofBusy,setProofBusy]=useState(false)
  const submitProof=async(e)=>{e.preventDefault();const id=selectedReport.id;const body=new FormData(e.currentTarget);setProofBusy(true);setProofMessage('');try{const r=await fetch(`${API_URL}/api/admin/reports/${id}/resolution`,{method:'POST',headers:{Authorization:`Bearer ${localStorage.getItem('nagarSevaAdminToken')}`},body});const data=await r.json();if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Resolution failed');setReports(old=>old.map(x=>x.id===id?{...x,...data.report}:x));setSelectedReport(old=>old?.id===id?{...old,...data.report}:old);setProofMessage('Resolution saved.')}catch(err){setProofMessage(err.message)}finally{setProofBusy(false)}}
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

  const handleDepartmentChange = async (reportId, departmentId) => {
    const token = localStorage.getItem('nagarSevaAdminToken')

    if (!token) {
      navigate('/admin/login', { replace: true })
      return
    }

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
            department_id: departmentId
              ? Number(departmentId)
              : null,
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

  const overdue = reports.filter(r => getSlaStatus(r, now) === 'Overdue').length
  const dueSoon = reports.filter(r => getSlaStatus(r, now) === 'Due Soon').length

  // Department-wise report calculations
  const departmentStats = departments.map((department) => {
    const departmentReports = reports.filter(
      (report) =>
        String(report.department_id) === String(department.id)
    )

    return {
      id: department.id,
      name: department.name,
      total: departmentReports.length,
      pending: departmentReports.filter(
        (report) => report.status?.toLowerCase() === 'submitted'
      ).length,
      inProgress: departmentReports.filter(
        (report) => report.status?.toLowerCase() === 'in progress'
      ).length,
      resolved: departmentReports.filter(
        (report) => report.status?.toLowerCase() === 'resolved'
      ).length,
    }
  })

  const unassignedReports = reports.filter(
    (report) => !report.department_id
  ).length

  // Search and filter reports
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

    const matchesDepartment =
      departmentFilter === 'All' ||
      (departmentFilter === 'Unassigned'
        ? !report.department_id
        : String(report.department_id) === departmentFilter)

    return (
      matchesSearch &&
      matchesStatus &&
      matchesSeverity &&
      matchesDepartment &&
      (slaFilter === 'All' || getSlaStatus(report, now) === slaFilter)
    )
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
      <div className="admin-dashboard-error">
        <p>{error}</p>
        <button onClick={handleLogout}>Back to Login</button>
      </div>
    )
  }

  return (
    <div className={`admin-dashboard ${collapsed ? 'ns-collapsed' : ''} ${darkMode ? 'ns-admin-dark' : ''}`}>
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          <h2>NagarSeva</h2>
          <span>ADMIN PANEL</span>
        </div>

        <nav className="admin-sidebar-nav">
          <button
            className={activePage === 'Overview' ? 'active' : ''}
            onClick={() => setActivePage('Overview')}
          >
            Overview
          </button>

          <button
            className={activePage === 'All Reports' ? 'active' : ''}
            onClick={() => setActivePage('All Reports')}
          >
            All Reports
          </button>
          <button className={activePage === 'Escalations' ? 'active' : ''} onClick={() => setActivePage('Escalations')}>
            Escalations
          </button>
          <button className={activePage === "Complaint Map" ? "active" : ""} onClick={() => setActivePage("Complaint Map")}>Complaint Map</button>
        </nav>

        <button
          className="admin-logout-button"
          onClick={handleLogout}
        >
          Logout
        </button>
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
            <button className="ns-control" aria-label="Toggle sidebar" aria-expanded={!collapsed} onClick={() => setCollapsed(v => !v)}>☰</button>
            <button className="ns-control" aria-label="Toggle theme" onClick={() => { localStorage.setItem('nagarSeva-theme', darkMode ? 'light' : 'dark'); setDarkMode(v => !v) }}>{darkMode ? '☀' : '☾'}</button>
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
                : activePage === 'Escalations' ? 'Escalation Management' : activePage === 'Complaint Map' ? 'Geographic Complaint Map' : 'All Civic Reports'}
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
              <div className="admin-stat-card">
                <h3>Overdue</h3>
                <p style={{ color: '#dc2626' }}>{overdue}</p>
              </div>
              <div className="admin-stat-card">
                <h3>Due Soon</h3>
                <p style={{ color: '#d97706' }}>{dueSoon}</p>
              </div>
            </section>
          )}

          {activePage === 'Overview' && <section className="ns-analytics">
            <article className="admin-reports"><h2>Resolution performance</h2><div className="ns-ring" style={{ '--rate': `${reports.length ? resolved / reports.length * 100 : 0}%` }}><div><strong>{reports.length ? Math.round(resolved / reports.length * 100) : 0}%</strong><small>Resolved</small></div></div><p>{resolved} of {reports.length} reports resolved</p></article>
            <article className="admin-reports"><h2>Report status breakdown</h2>{[['Pending',pending,'#d99428'],['In progress',inProgress,'#4284c7'],['Resolved',resolved,'#22a06b']].map(([label,value,color]) => <div className="ns-bar-row" key={label}><div><span>{label}</span><strong>{value}</strong></div><div className="ns-bar-track"><span style={{width: `${reports.length ? value / reports.length * 100 : 0}%`,background:color}}/></div></div>)}</article>
          </section>}
          {/* Department Overview */}
          {activePage === 'Overview' && (
            <section
              className="admin-reports"
              style={{ marginBottom: '24px' }}
            >
              <h2>Department Overview</h2>
              <p>
                Track the number and status of reports assigned
                to each active department.
              </p>

              {departmentStats.length === 0 ? (
                <p>No active departments available.</p>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      'repeat(auto-fit, minmax(230px, 1fr))',
                    gap: '16px',
                    marginTop: '18px',
                  }}
                >
                  {departmentStats.map((department) => (
                    <article
                      key={department.id}
                      style={{
                        padding: '18px',
                        border:
                          '1px solid var(--border-color, #d9e2dc)',
                        borderRadius: '14px',
                        background: 'var(--card-bg, #fff)',
                      }}
                    >
                      <h3 style={{ marginTop: 0 }}>
                        {department.name}
                      </h3>

                      <p
                        style={{
                          fontSize: '28px',
                          fontWeight: 700,
                          margin: '8px 0',
                        }}
                      >
                        {department.total}
                      </p>

                      <p
                        style={{
                          margin: '0 0 12px',
                          opacity: 0.7,
                        }}
                      >
                        Assigned reports
                      </p>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: '8px 14px',
                          fontSize: '13px',
                        }}
                      >
                        <span>
                          Pending: {department.pending}
                        </span>
                        <span>
                          In Progress: {department.inProgress}
                        </span>
                        <span>
                          Resolved: {department.resolved}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              <p
                style={{
                  marginTop: '18px',
                  fontWeight: 600,
                }}
              >
                Unassigned reports: {unassignedReports}
              </p>
            </section>
          )}

          {activePage === 'Escalations' && (
            <>
              <section className="admin-stats">
                {[1, 2, 3].map(level => (
                  <div className="admin-stat-card" key={level}>
                    <h3>Level {level} — Active</h3>
                    <p style={{ color: ['#d97706', '#ea580c', '#dc2626'][level - 1] }}>
                      {reports.filter(r => Number(r.escalation_level) === level && getSlaStatus(r, now) !== 'Resolved').length}
                    </p>
                  </div>
                ))}
              </section>
              <section className="admin-reports">
                <h2>Overdue complaints and latest escalations</h2>
                <p>Escalate unresolved overdue reports one level at a time. Citizens receive an in-app notification.</p>
                {escalationMessage && <p role="status">{escalationMessage}</p>}
                {reports.filter(r => getSlaStatus(r, now) === 'Overdue' || Number(r.escalation_level) > 0).length === 0 && <p>No eligible or escalated reports.</p>}
                <div style={{ display: 'grid', gap: 16, marginTop: 18 }}>
                  {reports.filter(r => getSlaStatus(r, now) === 'Overdue' || Number(r.escalation_level) > 0)
                    .sort((a, b) => Number(b.escalation_level || 0) - Number(a.escalation_level || 0))
                    .map(report => {
                      const level = Number(report.escalation_level || 0)
                      const eligible = getSlaStatus(report, now) === 'Overdue' && level < 3
                      return (
                        <article className="ns-escalation-card" key={report.id} style={{ border: '1px solid var(--border-color, #d9e2dc)', borderRadius: 14, padding: 18 }}>
                          <h3>#{report.id} — {report.category} <SlaBadge status={getSlaStatus(report, now)} /></h3>
                          <p>{report.area} · {report.department_name || 'Unassigned'} · {report.severity}</p>
                          <p><strong>Escalation:</strong> {level ? `Level ${level}` : 'Not escalated'}</p>
                          <p><strong>SLA deadline:</strong> {formatDeadline(report.sla_deadline)}</p>
                          {level > 0 && <p>Latest reason: {report.escalation_reason} · {formatDeadline(report.escalated_at)}</p>}
                          {eligible && (
                            <div style={{ display: 'grid', gap: 10, marginBottom: 12 }}>
                              <textarea className="admin-search-input" aria-label={`Escalation reason for report ${report.id}`} placeholder="Enter escalation reason (5–500 characters)" maxLength={500} rows={3} value={escalationReasons[report.id] || ''} onChange={e => setEscalationReasons(previous => ({ ...previous, [report.id]: e.target.value }))} />
                              <button className="admin-view-button" disabled={escalatingId !== null} onClick={() => handleEscalate(report)}>{escalatingId === report.id ? 'Escalating...' : `Escalate to Level ${level + 1}`}</button>
                            </div>
                          )}
                          {!eligible && <p>{getSlaStatus(report, now) === 'Resolved' ? 'Resolved — escalation closed' : level === 3 ? 'Maximum escalation level reached' : 'Not currently eligible'}</p>}
                          <button className="admin-view-button" onClick={() => handleViewDetails(report.id)}>View Details</button>
                        </article>
                      )
                    })}
                </div>
              </section>
            </>
          )}
          {activePage === 'Complaint Map' && <ComplaintMap reports={reports}/>}
          {activePage !== 'Escalations' && activePage !== 'Complaint Map' && (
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

              {/* Department Filter */}
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="admin-filter-select"
              >
                <option value="All">All Departments</option>
                <option value="Unassigned">Unassigned</option>

                {departments.map((department) => (
                  <option
                    key={department.id}
                    value={String(department.id)}
                  >
                    {department.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-report-filters">
              <select className="admin-filter-select" aria-label="SLA status" value={slaFilter} onChange={e => setSlaFilter(e.target.value)}>
                <option value="All">All SLA Statuses</option>
                {['Overdue', 'Due Soon', 'On Track', 'Resolved', 'Not Set'].map(status => <option key={status}>{status}</option>)}
              </select>
            </div>

            {updateMessage && (
              <p className="admin-update-message">
                {updateMessage}
              </p>
            )}

            {filteredReports.length === 0 ? (
              <p className="admin-empty-message">
                No reports found.
              </p>
            ) : (
              <div className="admin-table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Report ID</th>
                      <th>Category</th>
                      <th>Area</th>
                      <th>Severity</th>
                      <th>Department</th>
                      <th>Status</th>
                      <th>SLA Status</th>
                      <th>SLA Deadline</th>
                      <th>Photo</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredReports.map((report) => (
                      <tr key={report.id}>
                        <td>#{report.id}</td>
                        <td>{report.category}</td>
                        <td>{report.area}</td>

                        <td>
                          <span
                            className={`admin-severity ${report.severity?.toLowerCase()}`}
                          >
                            {report.severity || 'Not specified'}
                          </span>
                        </td>

                        <td>
                          {report.department_name || 'Unassigned'}
                        </td>

                        <td>
                          <select
                            value={report.status || 'Submitted'}
                            onChange={(e) =>
                              handleStatusChange(
                                report.id,
                                e.target.value
                              )
                            }
                            disabled={updatingId === report.id}
                            className="admin-status-select"
                          >
                            <option value="Submitted">
                              Submitted
                            </option>
                            <option value="In Progress">
                              In Progress
                            </option>
                            <option value="Resolved">
                              Resolved
                            </option>
                          </select>
                        </td>

                        <td><SlaBadge status={getSlaStatus(report, now)} /></td>
                        <td>{formatDeadline(report.sla_deadline)}</td>
                        <td>
                          {report.photo_url ? (
                            <img
                              src={getPhotoUrl(report.photo_url)}
                              alt="Report"
                              className="admin-report-thumbnail"
                            />
                          ) : (
                            'No photo'
                          )}
                        </td>

                        <td>
                          <button
                            className="admin-view-button"
                            onClick={() =>
                              handleViewDetails(report.id)
                            }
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
          )}
        </main>
      </div>

      {detailsLoading && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <p>Loading report details...</p>
          </div>
        </div>
      )}

      {detailsError && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <p>{detailsError}</p>
            <button onClick={() => setDetailsError('')}>
              Close
            </button>
          </div>
        </div>
      )}

      {selectedReport && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <div className="admin-modal-header">
              <h2>Report Details #{selectedReport.id}</h2>
              <button
                onClick={() => {
                  setSelectedReport(null)
                  setDetailsError('')
                  setDepartmentMessage('')
                }}
              >
                ×
              </button>
            </div>

            <div className="admin-modal-content">
              <p>
                <strong>Category:</strong>{' '}
                {selectedReport.category}
              </p>

              <p>
                <strong>Area:</strong> {selectedReport.area}
              </p>

              <p>
                <strong>Description:</strong>{' '}
                {selectedReport.description}
              </p>

              <p>
                <strong>Severity:</strong>{' '}
                {selectedReport.severity}
              </p>

              <p>
                <strong>Status:</strong>{' '}
                {selectedReport.status}
              </p>

              <p>
                <strong>Department:</strong>{' '}
                {selectedReport.department_name || 'Unassigned'}
              </p>

              <p><strong>SLA Status:</strong> <SlaBadge status={getSlaStatus(selectedReport, now)} /></p>
              <p><strong>SLA Deadline:</strong> {formatDeadline(selectedReport.sla_deadline)}</p>

              <p><strong>Escalation:</strong> {selectedReport.escalation_level ? `Level ${selectedReport.escalation_level}` : 'Not escalated'}</p>
              {selectedReport.escalation_level > 0 && <p><strong>Latest reason:</strong> {selectedReport.escalation_reason} — {formatDeadline(selectedReport.escalated_at)}</p>}
              <div className="admin-department-assignment">
                <label htmlFor="department-select">
                  Assign Department
                </label>

                <select
                  id="department-select"
                  value={selectedReport.department_id || ''}
                  onChange={(e) =>
                    handleDepartmentChange(
                      selectedReport.id,
                      e.target.value
                    )
                  }
                  disabled={assigningId === selectedReport.id}
                >
                  <option value="">Unassigned</option>

                  {departments.map((department) => (
                    <option
                      key={department.id}
                      value={department.id}
                    >
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>

              {assigningId === selectedReport.id && (
                <p>Updating department...</p>
              )}

              {departmentMessage && (
                <p>{departmentMessage}</p>
              )}

              {selectedReport.resolution_photo_url && <div className="admin-modal-photo"><h3>Resolution proof</h3><img src={getPhotoUrl(selectedReport.resolution_photo_url)} alt="Resolution evidence"/><p>{selectedReport.resolution_remarks}</p></div>}
              {selectedReport.status !== 'Resolved' && <form key={selectedReport.id} onSubmit={submitProof} style={{display:'grid',gap:12,margin:'20px 0'}}><h3>Resolve with proof</h3><label>After-resolution photo <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required/></label><label>Resolution remarks <textarea name="remarks" minLength={5} maxLength={1000} required/></label><button type="submit" disabled={proofBusy}>{proofBusy?'Saving…':'Upload proof and resolve'}</button></form>}
              {proofMessage&&<p role="status">{proofMessage}</p>}
              {selectedReport.photo_url && (
                <div className="admin-modal-photo">
                  <h3>Attached Photo</h3>
                  <img
                    src={getPhotoUrl(selectedReport.photo_url)}
                    alt="Civic report"
                  />
                </div>
              )}
            </div>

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
