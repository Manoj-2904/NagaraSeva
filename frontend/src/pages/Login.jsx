
import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'

const API_URL = 'http://127.0.0.1:8000'

function Login() {
  const navigate = useNavigate()
  const location = useLocation()

  const isAdminLogin = location.pathname.startsWith('/admin')

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const endpoint = isAdminLogin
        ? `${API_URL}/api/admin/login`
        : `${API_URL}/api/auth/login`

      const body = isAdminLogin
        ? { username: username.trim(), password }
        : { email: email.trim().toLowerCase(), password }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Login failed.')
      }

      if (isAdminLogin) {
        localStorage.setItem(
          'nagarSevaAdminToken',
          data.access_token
        )

        navigate('/admin/dashboard')
      } else {
        // Save citizen authentication across browser tabs
        localStorage.setItem(
          'nagarSevaCitizenToken',
          data.access_token
        )

        localStorage.setItem(
          'nagarSevaCitizenUser',
          JSON.stringify(data.user)
        )

        // Remove previous session-only credentials
        sessionStorage.removeItem('nagarSevaCitizenToken')
        sessionStorage.removeItem('nagarSevaCitizenUser')

        navigate('/citizen/home', { replace: true })
      }
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={`login-page app ${localStorage.getItem('nagarSeva-theme') === 'dark' ? 'dark' : 'light'}`}>
      <div className="login-card">
        <div className="login-icon">
          {isAdminLogin ? '🏛️' : '👤'}
        </div>

        <h1>
          {isAdminLogin ? 'Admin Login' : 'Citizen Login'}
        </h1>

        <p>
          {isAdminLogin
            ? 'Sign in to manage NagarSeva civic reports.'
            : 'Sign in to report and track civic issues in your area.'}
        </p>

        <form onSubmit={handleLogin}>
          {isAdminLogin ? (
            <>
              <label htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                placeholder="Enter admin username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </>
          ) : (
            <>
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                placeholder="Enter your registered email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </>
          )}

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {!isAdminLogin && (
          <p className="login-register">
            Don't have an account?{' '}
            <Link to="/register">Create an account</Link>
          </p>
        )}

        <button
          type="button"
          className="back-home"
          onClick={() => navigate('/')}
        >
          Back to Home
        </button>
      </div>
    </div>
  )
}

export default Login
