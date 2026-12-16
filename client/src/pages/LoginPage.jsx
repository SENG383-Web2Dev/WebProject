import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Heart, LockKeyhole, Mail, Smile, Stethoscope } from 'lucide-react'
import { getRoleHomePath, useAuth } from '../auth/useAuth.js'
import BrandMark from '../components/BrandMark.jsx'
import together from '../assets/together.jpg'
import hills from '../assets/hills.jpg'

const examples = [
  { name: 'Ayşe', role: 'Parent', email: 'ayse.demir@example.com', icon: Heart },
  { name: 'Mehmet', role: 'Specialist', email: 'mehmet.kaya@example.com', icon: Stethoscope },
  { name: 'Deniz', role: 'Child', email: 'deniz.demir@example.com', icon: Smile },
]

export default function LoginPage() {
  const { user, loading, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (loading) return <div className="status-message" role="status">Loading session...</div>
  if (user) return <Navigate to={getRoleHomePath(user.role)} replace />

  async function handleSubmit(event) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Email and password are required.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      await login(email.trim(), password)
    } catch (err) {
      setError(err.message || 'Could not log in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-scene">
        <picture>
          <source media="(max-width: 880px)" srcSet={hills} />
          <img className="login-art" src={together} alt="" fetchPriority="high" />
        </picture>
        <BrandMark />
        <div className="login-copy">
          <p>Growing together,<br /><em>step by step.</em></p>
          <span>A shared space for families and specialists to support every child’s development.</span>
        </div>
      </section>
      <div className="login-panel">
        <section className="login-card">
          <h1>Log in</h1>
          <p className="page-subtitle">Welcome back! Enter your details to continue.</p>
          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="form-field">
              <label htmlFor="email">Email</label>
              <div className="input-icon">
                <Mail size={20} />
                <input id="email" name="email" type="email" autoComplete="email"
                  placeholder="you@example.com" value={email} disabled={submitting}
                  onChange={(e) => setEmail(e.target.value)} required />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="password">Password</label>
              <div className="input-icon">
                <LockKeyhole size={19} />
                <input id="password" name="password" type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password" placeholder="Enter your password"
                  value={password} onChange={(e) => setPassword(e.target.value)} disabled={submitting} required />
                <button className="icon-btn" type="button" aria-label={showPassword ? 'Hide characters' : 'Show characters'}
                  onClick={() => setShowPassword(!showPassword)} aria-controls="password">
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>
            {error && <div className="alert-error" role="alert">{error}</div>}
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Logging in...' : 'Log in'} <ArrowRight size={19} />
            </button>
          </form>

          {/* Local seed shortcuts only fill credentials. The API determines the role. */}
          {import.meta.env.DEV && (
            <div className="examples">
              <p>Try a demo account</p>
              <div className="example-accounts">
                {examples.map(({ email: address, name, role, icon: Icon }) => (
                  <button type="button" key={address} disabled={submitting}
                    title={`Fill in ${name}’s demo credentials`}
                    onClick={() => {
                      setEmail(address)
                      setPassword('password123')
                      setShowPassword(false)
                      setError('')
                    }}>
                    <Icon size={21} />
                    <strong>{name}</strong>
                    {role}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
