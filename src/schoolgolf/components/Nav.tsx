'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function Nav({ teacher }: { teacher: boolean }) {
  const path = usePathname()
  const links = [['/schoolgolf', 'Home'], ['/schoolgolf/days', 'Golf days'], teacher ? ['/schoolgolf/players', 'Players'] : ['/schoolgolf/me', 'My golf']]
  return (
    <nav className="nav" aria-label="Main">
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={(href === '/schoolgolf' ? path === '/schoolgolf' : path.startsWith(href)) ? 'page' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
