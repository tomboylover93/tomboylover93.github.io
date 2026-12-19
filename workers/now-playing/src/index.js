const CLIENT = 'tomboylover93'
const API_VERSION = '1.16.1'
const LINKS_CACHE_VERSION = '2'
const COVER_SIZE = 300
const YTM_ORIGIN = 'https://music.youtube.com'
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'

const ALLOWED_ORIGINS = new Set([
  'https://tomboylover93.github.io',
  'http://localhost:4173',
  'http://localhost:5173',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:5173',
])

let ytmConfig = null

function isPrivateHost(hostname) {
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]') {
    return true
  }
  if (hostname.endsWith('.local')) return true
  const match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!match) return false
  const a = Number(match[1])
  const b = Number(match[2])
  return (
    a === 10 ||
    a === 127 ||
    (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}

function cors(request) {
  const origin = request.headers.get('Origin')
  let allow = 'https://tomboylover93.github.io'
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    allow = origin
  } else if (origin) {
    try {
      const url = new URL(origin)
      if (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        isPrivateHost(url.hostname)
      ) {
        allow = origin
      }
    } catch {
      // Ignore malformed origins.
    }
  }
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  }
}

function json(body, status, request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors(request),
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

function subsonicUrl(env, method, params = {}) {
  const url = new URL(`/rest/${method}`, env.NAVIDROME_URL)
  url.searchParams.set('apiKey', env.NAVIDROME_API_KEY)
  url.searchParams.set('v', API_VERSION)
  url.searchParams.set('c', CLIENT)
  url.searchParams.set('f', 'json')
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }
  return url
}

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim()
}

function firstArtist(value) {
  return String(value || '')
    .split(/\s*(?:•|·|,|\s\/\s|\sfeat\.?\s|\sfeaturing\s)\s*/i)[0]
    .trim()
}

function sameArtist(value, wanted) {
  return normalize(firstArtist(value)) === normalize(wanted)
}

function ytmSearchUrl(query) {
  return `${YTM_ORIGIN}/search?q=${encodeURIComponent(query)}`
}

function fallbackLinks(title, artist, album) {
  const lead = firstArtist(artist)
  return {
    title: ytmSearchUrl([title, lead].filter(Boolean).join(' ')),
    artist: ytmSearchUrl(lead),
    album: ytmSearchUrl([lead, album].filter(Boolean).join(' ')),
  }
}

function findAll(node, key, output = []) {
  if (!node || typeof node !== 'object') return output
  if (Array.isArray(node)) {
    for (const item of node) findAll(item, key, output)
    return output
  }
  if (key in node) output.push(node[key])
  for (const value of Object.values(node)) findAll(value, key, output)
  return output
}

function runData(runs = []) {
  return runs.map((run) => ({
    text: run.text || '',
    browseId: run.navigationEndpoint?.browseEndpoint?.browseId || '',
    pageType:
      run.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
        ?.browseEndpointContextMusicConfig?.pageType || '',
    videoId: run.navigationEndpoint?.watchEndpoint?.videoId || '',
  }))
}

async function getYtmConfig() {
  if (ytmConfig) return ytmConfig

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)

  try {
    const res = await fetch(`${YTM_ORIGIN}/`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const html = await res.text()
    const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1]
    const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1]
    if (!key || !version) return null
    ytmConfig = { key, version }
    return ytmConfig
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

async function ytmSearch(query) {
  const config = await getYtmConfig()
  if (!config) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)

  try {
    const res = await fetch(
      `${YTM_ORIGIN}/youtubei/v1/search?key=${config.key}&prettyPrint=false`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
          Origin: YTM_ORIGIN,
          Referer: `${YTM_ORIGIN}/`,
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB_REMIX',
              clientVersion: config.version,
              hl: 'en',
              gl: 'US',
            },
          },
          query,
        }),
        signal: controller.signal,
      },
    )
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

function findTrack(data, title, artist) {
  if (!data) return null

  const wantedTitle = normalize(title)
  const candidates = []

  for (const card of findAll(data, 'musicCardShelfRenderer')) {
    const titleRuns = runData(card.title?.runs)
    candidates.push({
      title: titleRuns[0]?.text || '',
      subtitle: runData(card.subtitle?.runs),
      videoId: card.onTap?.watchEndpoint?.videoId || titleRuns[0]?.videoId || '',
    })
  }

  for (const item of findAll(data, 'musicResponsiveListItemRenderer')) {
    const columns = item.flexColumns || []
    const titleRuns = runData(
      columns[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs,
    )
    const subtitle = runData(
      columns[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs,
    )
    const play =
      item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
        ?.playNavigationEndpoint
    candidates.push({
      title: titleRuns[0]?.text || '',
      subtitle,
      videoId: play?.watchEndpoint?.videoId || titleRuns[0]?.videoId || '',
    })
  }

  for (const candidate of candidates) {
    if (normalize(candidate.title) !== wantedTitle || !candidate.videoId) continue
    const artistRun = candidate.subtitle.find(
      (run) => run.pageType === 'MUSIC_PAGE_TYPE_ARTIST' && sameArtist(run.text, artist),
    )
    if (!artistRun) continue
    return { videoId: candidate.videoId, artistId: artistRun.browseId }
  }

  return null
}

function findArtist(data, artist) {
  if (!data) return null

  for (const card of findAll(data, 'musicCardShelfRenderer')) {
    const titleRuns = runData(card.title?.runs)
    const title = titleRuns[0]
    if (
      title &&
      title.pageType === 'MUSIC_PAGE_TYPE_ARTIST' &&
      title.browseId &&
      sameArtist(title.text, artist)
    ) {
      return title.browseId
    }
  }

  for (const item of findAll(data, 'musicResponsiveListItemRenderer')) {
    const columns = item.flexColumns || []
    const subtitle = runData(
      columns[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs,
    )
    const artistRun = subtitle.find(
      (run) => run.pageType === 'MUSIC_PAGE_TYPE_ARTIST' && sameArtist(run.text, artist),
    )
    if (artistRun?.browseId) return artistRun.browseId
  }

  return null
}

function albumPath(node, titleRuns = []) {
  const playlistId = findAll(node, 'watchPlaylistEndpoint')
    .map((entry) => entry.playlistId)
    .find((id) => id?.startsWith('OLAK5uy_'))
  if (playlistId) return `/playlist?list=${encodeURIComponent(playlistId)}`

  const browseId =
    titleRuns[0]?.browseId ||
    findAll(node, 'browseEndpoint')
      .map((entry) => entry.browseId)
      .find((id) => id?.startsWith('MPREb_'))
  if (browseId) return `/browse/${encodeURIComponent(browseId)}`

  return ''
}

function findAlbum(data, album, artist) {
  if (!data) return null

  const wantedAlbum = normalize(album)

  for (const card of findAll(data, 'musicCardShelfRenderer')) {
    const titleRuns = runData(card.title?.runs)
    if (
      !titleRuns[0] ||
      titleRuns[0].pageType !== 'MUSIC_PAGE_TYPE_ALBUM' ||
      normalize(titleRuns[0].text) !== wantedAlbum
    ) {
      continue
    }
    const subtitle = runData(card.subtitle?.runs)
    const artistRun = subtitle.find(
      (run) => run.pageType === 'MUSIC_PAGE_TYPE_ARTIST' && sameArtist(run.text, artist),
    )
    if (!artistRun) continue
    const path = albumPath(card, titleRuns)
    if (path) return path
  }

  for (const item of findAll(data, 'musicResponsiveListItemRenderer')) {
    const columns = item.flexColumns || []
    const titleRuns = runData(
      columns[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs,
    )
    const subtitle = runData(
      columns[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs,
    )
    if (
      normalize(titleRuns[0]?.text) !== wantedAlbum ||
      !subtitle.some((run) => normalize(run.text) === 'album')
    ) {
      continue
    }
    const artistRun = subtitle.find(
      (run) => run.pageType === 'MUSIC_PAGE_TYPE_ARTIST' && sameArtist(run.text, artist),
    )
    if (!artistRun) continue
    const path = albumPath(item)
    if (path) return path
  }

  return null
}

async function ytmusicLinks(title, artist, album) {
  const lead = firstArtist(artist)
  const fallback = fallbackLinks(title, lead, album)
  if (!title || !lead) return fallback

  const [trackData, artistData, albumData] = await Promise.all([
    ytmSearch([title, lead].filter(Boolean).join(' ')),
    ytmSearch(lead),
    album ? ytmSearch([album, lead].filter(Boolean).join(' ')) : Promise.resolve(null),
  ])

  const track = findTrack(trackData, title, lead)
  const artistId = track?.artistId || findArtist(artistData, lead)
  const albumResult = album ? findAlbum(albumData, album, lead) : null

  return {
    title: track ? `${YTM_ORIGIN}/watch?v=${encodeURIComponent(track.videoId)}` : fallback.title,
    artist: artistId ? `${YTM_ORIGIN}/channel/${encodeURIComponent(artistId)}` : fallback.artist,
    album: albumResult ? `${YTM_ORIGIN}${albumResult}` : fallback.album,
  }
}

async function currentTrack(env) {
  const res = await fetch(subsonicUrl(env, 'getNowPlaying'))
  if (!res.ok) throw new Error(`http ${res.status}`)

  const payload = await res.json()
  const response = payload['subsonic-response']
  if (!response || response.status !== 'ok') {
    throw new Error(response?.error?.code === 44 ? 'invalid-api-key' : 'upstream')
  }

  const raw = response.nowPlaying?.entry ?? []
  const entries = Array.isArray(raw) ? raw : [raw]
  const user = env.NAVIDROME_LISTENER || 'alex'
  const entry = entries
    .filter((item) => !user || item.username === user)
    .sort((a, b) => (a.minutesAgo ?? 0) - (b.minutesAgo ?? 0))[0]

  if (!entry) return { playing: false }

  return {
    playing: true,
    id: entry.id,
    title: entry.title || '',
    artist: (entry.displayArtist || entry.artist || '').replace(/\s*•\s*/g, ', '),
    album: entry.album || '',
    duration: Number(entry.duration) || 0,
    positionMs: Number(entry.positionMs) || 0,
    state: entry.state || 'playing',
    coverArt: entry.coverArt || '',
    updatedAt: Date.now(),
  }
}

async function songCoverMatches(env, songId, coverId) {
  try {
    const res = await fetch(subsonicUrl(env, 'getSong', { id: songId }))
    if (!res.ok) return false
    const payload = await res.json()
    const raw = payload['subsonic-response']?.song
    const song = Array.isArray(raw) ? raw[0] : raw
    return Boolean(song && song.coverArt === coverId)
  } catch {
    return false
  }
}

function coverCacheKey(request, id, size) {
  const url = new URL('/cover-cache', request.url)
  url.searchParams.set('id', id)
  url.searchParams.set('size', String(size))
  return new Request(url.href, { method: 'GET' })
}

function cachedCoverResponse(cached, request) {
  const headers = new Headers(cors(request))
  headers.set('Content-Type', cached.headers.get('Content-Type') || 'image/jpeg')
  headers.set('Cache-Control', 'public, max-age=31536000, immutable')
  headers.set('X-Content-Type-Options', 'nosniff')
  return new Response(cached.body, { status: 200, headers })
}

async function cover(env, request, id, size, permanent = false) {
  const ttl = permanent ? 31536000 : 300
  const res = await fetch(subsonicUrl(env, 'getCoverArt', { id, size }), {
    cf: { cacheTtl: ttl, cacheEverything: true },
  })
  if (!res.ok) return new Response('cover unavailable', { status: 502, headers: cors(request) })

  const headers = new Headers(cors(request))
  headers.set('Content-Type', res.headers.get('Content-Type') || 'image/jpeg')
  headers.set(
    'Cache-Control',
    permanent ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
  )
  headers.set('X-Content-Type-Options', 'nosniff')
  return new Response(res.body, { status: 200, headers })
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors(request) })
    }

    const url = new URL(request.url)
    const limited =
      url.pathname === '/now-playing' ||
      url.pathname === '/cover' ||
      url.pathname === '/ytmusic-links'

    if (env.RATE_LIMITER && limited) {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
      const { success } = await env.RATE_LIMITER.limit({ key: ip })
      if (!success) return json({ error: 'rate limited' }, 429, request)
    }

    if (url.pathname === '/ytmusic-links') {
      const title = (url.searchParams.get('title') || '').trim()
      const artist = (url.searchParams.get('artist') || '').trim()
      const album = (url.searchParams.get('album') || '').trim()

      if (
        !title ||
        !artist ||
        title.length > 200 ||
        artist.length > 200 ||
        album.length > 200
      ) {
        return json({ error: 'invalid query' }, 400, request)
      }

      const cache = typeof caches !== 'undefined' ? caches.default : null
      const cacheUrl = new URL('/ytmusic-links', url.origin)
      cacheUrl.searchParams.set('v', LINKS_CACHE_VERSION)
      cacheUrl.searchParams.set('title', title)
      cacheUrl.searchParams.set('artist', artist)
      cacheUrl.searchParams.set('album', album)
      const cacheKey = new Request(cacheUrl.href, { method: 'GET' })

      if (cache) {
        const cached = await cache.match(cacheKey)
        if (cached) return json(await cached.json(), 200, request)
      }

      const links = await ytmusicLinks(title, artist, album)
      if (cache) {
        const save = cache.put(
          cacheKey,
          new Response(JSON.stringify(links), {
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'public, max-age=3600',
            },
          }),
        )
        if (ctx?.waitUntil) ctx.waitUntil(save)
        else await save
      }

      return json(links, 200, request)
    }

    if (!env.NAVIDROME_API_KEY) {
      return json({ playing: false, error: 'not configured' }, 500, request)
    }

    try {
      if (url.pathname === '/now-playing') {
        const data = await currentTrack(env)
        if (data.coverArt) {
          data.cover = new URL(
            `/cover?id=${encodeURIComponent(data.coverArt)}&size=${COVER_SIZE}`,
            url.origin,
          ).href
        }
        delete data.coverArt
        return json(data, 200, request)
      }

      if (url.pathname === '/cover') {
        const id = url.searchParams.get('id')
        const song = url.searchParams.get('song')
        const favorite = url.searchParams.get('fav') === '1'
        if (!id || id.length > 128) {
          return json({ error: 'cover unavailable' }, 404, request)
        }

        const size = Math.min(
          COVER_SIZE,
          Math.max(64, Number(url.searchParams.get('size')) || COVER_SIZE),
        )

        if (favorite) {
          const cache = typeof caches !== 'undefined' ? caches.default : null
          const cacheKey = cache ? coverCacheKey(request, id, size) : null
          if (cache && cacheKey) {
            const cached = await cache.match(cacheKey)
            if (cached) return cachedCoverResponse(cached, request)
          }

          if (!song || song.length > 128 || !(await songCoverMatches(env, song, id))) {
            return json({ error: 'cover unavailable' }, 404, request)
          }

          const response = await cover(env, request, id, size, true)
          if (cache && cacheKey && response.ok) {
            try {
              await cache.put(cacheKey, response.clone())
            } catch {
              // Ignore cache write failures and still return the cover.
            }
          }
          return response
        }

        const current = await currentTrack(env)
        const isCurrent = current.playing && current.coverArt === id
        if (!isCurrent) {
          if (
            !song ||
            song.length > 128 ||
            !(await songCoverMatches(env, song, id))
          ) {
            return json({ error: 'cover unavailable' }, 404, request)
          }
        }

        return await cover(env, request, id, size, false)
      }

      return json({ error: 'not found' }, 404, request)
    } catch (error) {
      const invalidKey = error?.message === 'invalid-api-key'
      return json(
        { playing: false, error: invalidKey ? 'invalid api key' : 'upstream unavailable' },
        502,
        request,
      )
    }
  },
}
