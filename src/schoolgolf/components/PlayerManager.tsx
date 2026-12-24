'use client'

import Link from 'next/link'
import { useState } from 'react'
import { saveMember, setActive } from '@/app/schoolgolf/actions'
import type { Member } from '@/schoolgolf/lib/types'
import { useRun } from './useRun'

export function PlayerManager({ members }: { members: Member[] }) {
  const { run, pending, error } = useRun()
  const [editing, setEditing] = useState<string | null>(null)
  const active = members.filter((m) => m.active)
  const archived = members.filter((m) => !m.active)
  return (
    <>
      <div style={{ margin: '20px 0' }}>
        {editing === 'new'
          ? <div className="panel" style={{ maxWidth: 560 }}><h3>Add a student</h3><PlayerForm done={() => setEditing(null)} /></div>
          : <button className="primary" onClick={() => setEditing('new')}>Add a student</button>}
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      <ul className="list">
        {active.map((m) => (
          <li key={m.id}>
            {editing === m.id ? (
              <div style={{ padding: '18px 0' }}><PlayerForm member={m} done={() => setEditing(null)} /></div>
            ) : (
              <div className="line wrap">
                <div className="who-is">
                  <Link href={`/schoolgolf/players/${m.id}`}><strong>{m.name}</strong></Link>
                  <p className="quiet small">{m.grade && `Grade ${m.grade}, `}{m.email}{!m.joined && '. Has not signed in yet'}</p>
                </div>
                <div className="row" style={{ gap: 0 }}>
                  <button className="plain" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m.id)}>Edit</button>
                  <button className="plain danger" aria-label={`Archive ${m.name}`} disabled={pending} onClick={() => {
                    if (confirm(`Archive ${m.name}? They will be signed out and cannot be picked, but their results are kept.`)) run(() => setActive(m.id, false))
                  }}>Archive</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!active.length && <p className="quiet">No students yet.</p>}
      {archived.length > 0 && (
        <>
          <h2>Archived</h2>
          <ul className="list">
            {archived.map((m) => (
              <li key={m.id} className="line">
                <Link href={`/schoolgolf/players/${m.id}`}>{m.name}</Link>
                <button className="plain" aria-label={`Restore ${m.name}`} disabled={pending} onClick={() => run(() => setActive(m.id, true))}>Restore</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function PlayerForm({ member, done }: { member?: Member; done: () => void }) {
  const { run, pending, error } = useRun()
  return (
    <form className="form" onSubmit={(e) => {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      run(() => saveMember(member?.id ?? null, String(f.get('name')), Number(f.get('grade')) || null, String(f.get('email'))), done)
    }}>
      <label>Full name<input name="name" required autoFocus maxLength={80} autoComplete="off" defaultValue={member?.name} /></label>
      <label>Email for signing in<input name="email" type="email" required maxLength={254} autoComplete="off" defaultValue={member?.email ?? ''} /></label>
      <label>Grade
        <select name="grade" defaultValue={member?.grade ?? ''}>
          <option value="">Not set</option>
          {[8, 9, 10, 11, 12].map((g) => <option key={g}>{g}</option>)}
        </select>
      </label>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="row start">
        <button className="primary" disabled={pending}>{member ? 'Save' : 'Add student'}</button>
        <button type="button" onClick={done}>Cancel</button>
      </div>
    </form>
  )
}
