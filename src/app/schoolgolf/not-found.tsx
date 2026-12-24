import Link from 'next/link'

export default function NotFound() {
  return <div className="form"><h1>Page not found</h1><p className="quiet">It may have been removed.</p><div><Link className="button" href="/schoolgolf">Go to home</Link></div></div>
}
