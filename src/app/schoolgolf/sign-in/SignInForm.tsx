'use client'

import { useState } from 'react'
import { sendCode, verifyCode } from '../actions'
import { useRun } from '@/schoolgolf/components/useRun'

export function SignInForm() {
  const { run, pending, error } = useRun()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (sent) run(() => verifyCode(email, code))
        else run(() => sendCode(email), () => setSent(true))
      }}
    >
      {sent ? (
        <>
          <p>We sent a code to <strong>{email}</strong>. It works for 10 minutes.</p>
          <label>Code
            <input key="code" autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        </>
      ) : (
        <label>Email address
          <input key="email" required type="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      )}
      {error && <p className="notice" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{sent ? 'Sign in' : 'Email me a code'}</button>
      {sent && <button type="button" className="plain" onClick={() => { setSent(false); setCode('') }}>Use a different email</button>}
    </form>
  )
}
