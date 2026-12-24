import type { Metadata, Viewport } from 'next'
import { Barlow_Condensed, Cinzel, Inter } from 'next/font/google'
import Link from 'next/link'
import { Nav } from '@/schoolgolf/components/Nav'
import { signOut } from './actions'
import { getSession } from '@/schoolgolf/lib/data'
import './globals.css'

const barlow = Barlow_Condensed({ subsets: ['latin'], weight: '700', variable: '--barlow' })
const inter = Inter({ subsets: ['latin'], variable: '--inter' })
const cinzel = Cinzel({ subsets: ['latin'], weight: '700', variable: '--cinzel' })

export const metadata: Metadata = {
  title: { default: 'School Golf', template: '%s · School Golf' },
  manifest: '/schoolgolf/manifest.webmanifest',
  openGraph: null, twitter: null, alternates: null,
  description: 'Golf days, teams and scores.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'School Golf', statusBarStyle: 'black' },
}
export const viewport: Viewport = { themeColor: '#090909', viewportFit: 'cover' }

export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  const user = typeof session === 'object' ? session : null
  return (
    <div lang="en-ZA" className={`schoolgolf ${barlow.variable} ${inter.variable} ${cinzel.variable}`}>
      
        {user && (
          <header className="bar">
            <div>
              <Link href="/schoolgolf" className="brand">SCHOOL GOLF</Link>
              <Nav teacher={user.role === 'teacher'} />
            </div>
          </header>
        )}
        <main>{children}</main>
        <footer className="row wrap">
          <span>Powered by Fairway</span>
          {user && (
            <form action={signOut} className="row wrap">
              <span>{user.name}</span>
              <button className="plain">Sign out</button>
            </form>
          )}
        </footer>
      
    </div>
  )
}
