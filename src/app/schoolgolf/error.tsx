'use client'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="form"><h1>This page did not load</h1><p className="quiet">Check your connection and try again.</p><div><button className="primary" onClick={reset}>Try again</button></div></div>
}
