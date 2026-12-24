import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'School Golf',
    short_name: 'School Golf',
    description: 'Golf days, teams and scores.',
    scope: '/schoolgolf',
    start_url: '/schoolgolf',
    display: 'standalone',
    background_color: '#090909',
    theme_color: '#090909',
    icons: [
      { src: '/schoolgolf/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/schoolgolf/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
}
