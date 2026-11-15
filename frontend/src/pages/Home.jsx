
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import '../App.css'

const services = [
  {
    icon: '♻️',
    title: 'Clean Streets',
    description: 'Report garbage, litter and illegal dumping.',
    color: 'green',
  },
  {
    icon: '🛣️',
    title: 'Better Infrastructure',
    description: 'Report potholes, damaged roads and streetlights.',
    color: 'orange',
  },
  {
    icon: '💧',
    title: 'Reliable Public Utilities',
    description: 'Report water leakage, drainage and power issues.',
    color: 'blue',
  },
  {
    icon: '🌱',
    title: 'Greener Bengaluru',
    description: 'Help protect trees, parks and public spaces.',
    color: 'purple',
  },
]

function Home() {
  const [darkMode, setDarkMode] = useState(
    () => localStorage.getItem('nagarSeva-theme') === 'dark'
  )

  useEffect(() => {
    localStorage.setItem('nagarSeva-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  return (
    <div className={`app ${darkMode ? 'dark' : 'light'}`}>
      <header className="navbar">
        <Link className="brand" to="/" aria-label="NagarSeva home">
          <span className="brand-icon">🌿</span>
          <span>
            <strong>NagarSeva</strong>
            <small>Bengaluru · Karnataka</small>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link className="active" to="/">Home</Link>
          <Link to="/report">Report Issue</Link>
          <Link to="/my-reports">My Reports</Link>
          <Link to="/track-issue">Track Issue</Link>
          <a href="#services">Services</a>
          <a href="#about">About</a>
        </nav>

        <div className="nav-actions">
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setDarkMode((previous) => !previous)}
            aria-label={
              darkMode ? 'Switch to light theme' : 'Switch to dark theme'
            }
          >
            {darkMode ? '☀️ Light' : '🌙 Dark'}
          </button>

          <Link className="login-button" to="/admin/login">
            Admin Login
          </Link>

          <Link className="login-button" to="/login">
            Log in
          </Link>

          <Link className="signup-button" to="/login">
            Get Started ↗
          </Link>
        </div>
      </header>

      <main>
        <section className="hero-section" id="home">
          <div className="hero-content">
            <span className="eyebrow">
              <span className="live-dot" />
              A SMARTER, CLEANER BENGALURU
            </span>

            <h1>
              Cleaner Bengaluru.
              <br />
              <span>Happier Communities.</span>
            </h1>

            <p className="hero-description">
              See an issue? Help make a difference. Report civic problems,
              track progress and help build a better city together.
            </p>

            <div className="hero-actions">
              <Link className="primary-button" to="/report">
                Report an Issue <span>↗</span>
              </Link>

              <a className="secondary-button" href="#services">
                Explore Services
              </a>
            </div>

            <div className="trust-note">
              <span className="trust-icon">✓</span>
              Your report matters. Your community matters.
            </div>
          </div>

          <div className="hero-visual">
            <div className="city-orbit orbit-one" />
            <div className="city-orbit orbit-two" />

            <div className="city-badge badge-top">
              <span>📍</span>
              <span>
                <strong>Bengaluru, KA</strong>
                <small>Starting with our community</small>
              </span>
            </div>

            <div
              className="city-illustration"
              role="img"
              aria-label="Illustration of a greener city"
            >
              <div className="sun" />
              <div className="cloud cloud-one" />
              <div className="cloud cloud-two" />
              <div className="building building-one" />
              <div className="building building-two" />
              <div className="building building-three" />
              <div className="building building-four" />
              <div className="tree tree-one">🌳</div>
              <div className="tree tree-two">🌲</div>
              <div className="tree tree-three">🌳</div>
              <div className="road" />
              <div className="road-line" />
              <div className="location-pin">✓</div>
            </div>

            <div className="city-badge badge-bottom">
              <span className="badge-check">✓</span>
              <span>
                <strong>Every report counts</strong>
                <small>Small actions. Better neighbourhoods.</small>
              </span>
            </div>
          </div>
        </section>

        <section className="impact-strip" id="about">
          <div className="impact-intro">
            <span className="impact-icon">🏙️</span>
            <div>
              <strong>One city. One community.</strong>
              <small>Working towards a better Bengaluru.</small>
            </div>
          </div>

          <div className="impact-item">
            <span className="impact-symbol">♻️</span>
            <div>
              <strong>Cleaner</strong>
              <small>Public spaces</small>
            </div>
          </div>

          <div className="impact-item">
            <span className="impact-symbol">🛣️</span>
            <div>
              <strong>Safer</strong>
              <small>Roads and streets</small>
            </div>
          </div>

          <div className="impact-item">
            <span className="impact-symbol">🌱</span>
            <div>
              <strong>Greener</strong>
              <small>Neighbourhoods</small>
            </div>
          </div>
        </section>

        <section className="services-section" id="services">
          <div className="section-heading">
            <div>
              <span className="eyebrow">YOUR CITY, YOUR VOICE</span>
              <h2>
                How can we help <span>your neighbourhood?</span>
              </h2>
              <p>
                Choose a civic issue to get started. Every report helps.
              </p>
            </div>

            <Link className="text-link" to="/report">
              View all services ↗
            </Link>
          </div>

          <div className="service-grid">
            {services.map((service) => (
              <article className="service-card" key={service.title}>
                <div className={`service-icon ${service.color}`}>
                  {service.icon}
                </div>

                <h3>{service.title}</h3>
                <p>{service.description}</p>

                <Link to="/report" className="card-link">
                  Report an issue <span>→</span>
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="community-banner">
          <div>
            <span className="eyebrow">BETTER CITIES BEGIN WITH US</span>
            <h2>Let's make Bengaluru better, together.</h2>
            <p>
              Notice something that needs attention? Be the first step
              towards change.
            </p>
          </div>

          <Link to="/report" className="primary-button">
            Make a Difference <span>↗</span>
          </Link>
        </section>
      </main>

      <footer className="footer">
        <Link className="brand footer-brand" to="/">
          <span className="brand-icon">🌿</span>
          <span>
            <strong>NagarSeva</strong>
            <small>Bengaluru · Karnataka</small>
          </span>
        </Link>

        <p>Building better communities, one report at a time.</p>
        <span className="footer-tag">A civic intelligence platform</span>
      </footer>
    </div>
  )
}

export default Home
