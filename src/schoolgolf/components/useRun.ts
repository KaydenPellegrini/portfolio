'use client'

import { useState, useTransition } from 'react'
import type { Result } from '@/app/schoolgolf/actions'

/** Runs a server action, keeping its message on screen if it is refused. */
export function useRun() {
  const [pending, start] = useTransition()
  const [error, setError] = useState('')
  const run = (action: () => Promise<Result | void>, done?: (result: Result) => void) =>
    start(async () => {
      setError('')
      try {
        const result = (await action()) ?? {}
        if (result.error) setError(result.error)
        else done?.(result)
      } catch (e) {
        // Next signals a redirect by throwing, and that has to pass through.
        if (e && typeof e === 'object' && 'digest' in e && String(e.digest).startsWith('NEXT_')) throw e
        setError('No connection. Nothing was changed.')
      }
    })
  return { run, pending, error }
}
