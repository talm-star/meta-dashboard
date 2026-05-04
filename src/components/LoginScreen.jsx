import { useState } from 'react'

export default function LoginScreen({ onLogin }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState(false)
  const [shake, setShake] = useState(false)

  const handleSubmit = e => {
    e.preventDefault()
    if (password === import.meta.env.VITE_DASHBOARD_PASSWORD) {
      sessionStorage.setItem('dashboard_auth', '1')
      onLogin()
    } else {
      setError(true)
      setShake(true)
      setPassword('')
      setTimeout(() => setShake(false), 500)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#1a1a2e',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      <form
        onSubmit={handleSubmit}
        className={shake ? 'login-shake' : ''}
        style={{
          background: '#fff',
          borderRadius: 16,
          padding: '48px 40px',
          width: 360,
          boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 8 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14,
            background: '#1a1a2e', color: '#fff',
            fontSize: 28, fontWeight: 700,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 16px',
          }}>M</div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: '#1a1a2e' }}>Meta Dashboard</h2>
          <p style={{ color: '#888', fontSize: 14, marginTop: 4 }}>Enter your password to continue</p>
        </div>

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={e => { setPassword(e.target.value); setError(false) }}
          autoFocus
          style={{
            padding: '12px 16px',
            fontSize: 16,
            border: `2px solid ${error ? '#e53935' : '#e0e0e0'}`,
            borderRadius: 10,
            outline: 'none',
            transition: 'border-color 0.2s',
          }}
        />

        {error && (
          <p style={{ color: '#e53935', fontSize: 13, marginTop: -10 }}>
            Wrong password. Try again.
          </p>
        )}

        <button
          type="submit"
          style={{
            background: '#1a1a2e',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '13px',
            fontSize: 15,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Sign In
        </button>
      </form>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%, 60% { transform: translateX(-8px); }
          40%, 80% { transform: translateX(8px); }
        }
        .login-shake { animation: shake 0.4s ease; }
      `}</style>
    </div>
  )
}
