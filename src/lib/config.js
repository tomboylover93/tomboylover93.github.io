const DEFAULT_NOW_PLAYING_URL = 'https://now-playing.tomboylover93.workers.dev/now-playing'

export const NOW_PLAYING_URL = import.meta.env.VITE_NOW_PLAYING_URL || DEFAULT_NOW_PLAYING_URL

export const YTMUSIC_LINKS_URL = NOW_PLAYING_URL.startsWith('http')
  ? new URL('/ytmusic-links', NOW_PLAYING_URL).href
  : ''
