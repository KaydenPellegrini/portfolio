import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const runtime = 'nodejs'
type Point = {lat: number; lon: number}
type Element = {id: number; tags?: Record<string,string>; geometry?: Point[]}

// Only query the known mapped course boundary, never the golfer's coordinates.
// A venue point or an unrelated nearby course is not evidence of a hole layout.
export async function GET(request: Request) {
  const venue = new URL(request.url).searchParams.get('venue') ?? ''
  if (!/^ZA\d{3}$/.test(venue)) return Response.json({error: 'Unknown venue'}, {status: 400})
  try {
    const index = JSON.parse(await readFile(path.join(process.cwd(), 'public/golf/locations.json'), 'utf8'))
    const object = index.points[venue]?.[2]
    const match = /^(way|relation)\/(\d+)$/.exec(object || '')
    if (!match) return Response.json({holes: []})
    const query = `[out:json][timeout:12];${match[1]}(${match[2]});map_to_area->.course;way["golf"="hole"](area.course);out tags geom;`
    const result = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(query), {
      next: {revalidate: 86400},
      signal: AbortSignal.timeout(15000),
      headers: {'User-Agent': 'Fairway golf course map (https://www.kayden.co.za/golf)'},
    })
    if (!result.ok) throw Error('Map unavailable')
    const data = await result.json() as {elements?: Element[]}
    if (!Array.isArray(data.elements)) throw Error('Invalid map')
    const holes = data.elements.slice(0, 100).flatMap(e => {
      const ref = e.tags?.ref?.trim()
      if (!ref || !/^\d{1,2}$/.test(ref) || !e.geometry || e.geometry.length < 2 || e.geometry.length > 500) return []
      const points = e.geometry.map(p => [p.lat, p.lon])
      if (!points.every(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return []
      return [{id: e.id, number: Number(ref), name: e.tags?.name?.slice(0,100) || '', points}]
    })
    return Response.json({holes}, {headers: {'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400'}})
  } catch {
    return Response.json({error: 'Course mapping service unavailable. Try again later.'}, {status: 503})
  }
}
