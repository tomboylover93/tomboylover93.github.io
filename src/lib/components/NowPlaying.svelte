<script>
  import { onMount } from 'svelte'

  let {
    endpoint = '',
    linksEndpoint = '',
    heading = "what i'm listening to now",
    idleText = 'nothing playing',
    unavailableText = 'now playing unavailable',
    likesHeading = 'songs i like',
    likes = [],
  } = $props()

  let playing = $state(false)
  let title = $state('')
  let artist = $state('')
  let album = $state('')
  let cover = $state('')
  let duration = $state(0)
  let elapsed = $state(0)
  let state = $state('stopped')
  let failed = $state(false)

  let basePosition = 0
  let baseTime = 0
  let busy = false
  let linksKey = ''
  let linksReady = $state(false)
  let exactLinks = $state({})

  function firstArtist(value) {
    return String(value || '')
      .split(/\s*(?:•|·|,|\s\/\s|\sfeat\.?\s|\sfeaturing\s)\s*/i)[0]
      .trim()
  }

  function ytmusicSearch(...parts) {
    const query = parts.filter(Boolean).join(' ')
    return `https://music.youtube.com/search?q=${encodeURIComponent(query)}`
  }

  function formatTime(value) {
    const total = Math.max(0, Math.floor(value))
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    const seconds = total % 60
    if (hours) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`
  }

  async function load() {
    if (!endpoint) {
      playing = false
      return
    }
    if (busy) return

    busy = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)

    try {
      const res = await fetch(endpoint, {
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'omit',
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      failed = false

      if (!data.playing) {
        playing = false
        return
      }

      playing = true
      title = data.title || ''
      artist = data.artist || ''
      album = data.album || ''
      cover = data.cover || ''
      duration = Number(data.duration) || 0
      state = data.state || 'playing'
      basePosition = (Number(data.positionMs) || 0) / 1000
      baseTime = Date.now()
      elapsed = Math.min(duration, basePosition)

      const key = `${title}\u0000${artist}\u0000${album}`
      if (key !== linksKey) {
        linksKey = key
        linksReady = false
        exactLinks = {}
        loadLinks(key, title, artist, album)
      }
    } catch {
      failed = true
      playing = false
    } finally {
      clearTimeout(timeout)
      busy = false
    }
  }

  async function loadLinks(key, title, artist, album) {
    if (!linksEndpoint) {
      linksReady = true
      return
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)

    try {
      const url = new URL(linksEndpoint)
      url.searchParams.set('title', title)
      url.searchParams.set('artist', artist)
      url.searchParams.set('album', album)

      const res = await fetch(url, {
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'omit',
      })
      if (res.ok) {
        const data = await res.json()
        if (linksKey === key && data && typeof data === 'object') exactLinks = data
      }
    } catch {
      exactLinks = {}
    } finally {
      clearTimeout(timeout)
      if (linksKey === key) linksReady = true
    }
  }

  function tick() {
    if (!playing || state !== 'playing' || !duration) return
    elapsed = Math.min(duration, basePosition + (Date.now() - baseTime) / 1000)
  }

  let remaining = $derived(Math.max(0, duration - elapsed))
  let progress = $derived(duration ? Math.min(100, (elapsed / duration) * 100) : 0)
  let leadArtist = $derived(firstArtist(artist))
  let titleHref = $derived(exactLinks.title || ytmusicSearch(title, leadArtist))
  let artistHref = $derived(exactLinks.artist || ytmusicSearch(leadArtist))
  let albumHref = $derived(exactLinks.album || ytmusicSearch(leadArtist, album))

  onMount(() => {
    load()
    const poll = setInterval(() => {
      if (!document.hidden) load()
    }, 3000)
    const timer = setInterval(tick, 1000)
    const onVisible = () => {
      if (!document.hidden) load()
    }

    document.addEventListener('visibilitychange', onVisible)

    return () => {
      clearInterval(poll)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  })
</script>

{#snippet likesPanel()}
  <section class="likes-panel" aria-label={likesHeading}>
    <p class="label">{likesHeading}</p>
    <div class="recommendations">
      {#each likes as song (song.url || song.title)}
        <a
          class="rec"
          href={song.url || ytmusicSearch(song.title, firstArtist(song.artist))}
          target="_blank"
          rel="noopener noreferrer"
          title={`${song.title} — ${song.artist}`}
        >
          {#if song.cover}
            <img class="rec-cover" src={song.cover} alt="" />
          {:else}
            <span class="rec-cover rec-cover-empty" aria-hidden="true">♪</span>
          {/if}
          <span class="rec-text">
            <span class="rec-title">{song.title}</span>
            <span class="rec-artist">{song.artist}</span>
          </span>
        </a>
      {/each}
    </div>
  </section>
{/snippet}

{#if playing}
  <div class="player-stack">
    {@render likesPanel()}

    <div class="now-playing">
    <p class="label">{heading}</p>

    <div class="cover-wrap">
      {#if cover}
        <img class="cover" src={cover} alt="" loading="lazy" />
      {:else}
        <div class="cover cover-empty" aria-hidden="true">♪</div>
      {/if}

      <span
        class="state"
        role="img"
        title={state === 'playing' ? 'Playing' : 'Paused'}
        aria-label={state === 'playing' ? 'Now playing' : 'Playback paused'}
      >
        {#if state === 'playing'}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 5.5v13L18 12 8 5.5Z" />
          </svg>
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="7" y="5" width="3.5" height="14" rx="1" />
            <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
          </svg>
        {/if}
      </span>
    </div>

    <div class="meta" aria-live="polite">
      <p class="title">
        {#if linksReady}
          <a href={titleHref} target="_blank" rel="noopener noreferrer">{title}</a>
        {:else}
          {title}
        {/if}
      </p>
      <p class="artist">
        {#if linksReady}
          <a href={artistHref} target="_blank" rel="noopener noreferrer">{artist}</a>
        {:else}
          {artist}
        {/if}
      </p>
      <p class="album">
        {#if linksReady}
          <a href={albumHref} target="_blank" rel="noopener noreferrer">{album}</a>
        {:else}
          {album}
        {/if}
      </p>

      <div class="timeline">
        <div class="times">
          <span>{formatTime(elapsed)}</span>
          <span>-{formatTime(remaining)}</span>
        </div>
        <div
          class="bar"
          role="progressbar"
          aria-label="Track progress"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(progress)}
          aria-valuetext={`${formatTime(elapsed)} of ${formatTime(duration)}`}
        >
          <div class="fill" style:width={`${progress}%`}></div>
        </div>
      </div>
    </div>
    </div>
  </div>
{:else}
  <div class="player-stack">
    {@render likesPanel()}

    <div class="now-playing empty">
      <p class="label">{heading}</p>
      <p class="empty-note" aria-live="polite">{failed ? unavailableText : idleText}</p>
    </div>
  </div>
{/if}

<style>
  .player-stack {
    display: flex;
    flex-direction: column;
    width: 100%;
    min-width: 0;
  }

  .likes-panel {
    margin-bottom: 0.25rem;
    padding: 0.6rem;
    background:
      repeating-linear-gradient(
        180deg,
        rgba(255, 255, 255, 0.018) 0 2px,
        transparent 2px 4px
      ),
      rgba(12, 10, 19, 0.92);
    border: 2px solid rgba(196, 167, 231, 0.28);
    border-radius: var(--radius);
    box-shadow:
      0 14px 34px rgba(0, 0, 0, 0.5),
      inset 0 1px 0 rgba(255, 255, 255, 0.04);
    text-shadow: none;
  }

  .likes-panel .label {
    margin: 0 0 0.2rem;
    color: var(--gold);
    font-family: var(--font);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    line-height: 1.2;
    text-transform: lowercase;
  }

  .recommendations {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.15rem 0.35rem;
  }

  .rec {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    padding: 1px;
    color: var(--text);
    text-decoration: none;
    background: rgba(12, 10, 19, 0.92);
    border: 1px solid rgba(196, 167, 231, 0.24);
    border-radius: var(--radius);
    transition:
      background-color 0.18s ease,
      border-color 0.18s ease;
  }

  .rec:hover,
  .rec:focus-visible {
    background: rgba(246, 193, 119, 0.1);
    border-color: rgba(246, 193, 119, 0.5);
    color: var(--text);
    text-decoration: none;
  }

  .rec-cover {
    display: block;
    flex: 0 0 28px;
    width: 28px;
    height: 28px;
    object-fit: cover;
    background: #0a0812;
    border: 1px solid rgba(196, 167, 231, 0.25);
    border-radius: var(--radius);
  }

  .rec-cover-empty {
    display: grid;
    place-items: center;
    color: var(--subtle);
    font-size: 0.9rem;
  }

  .rec-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.2;
  }

  .rec-title,
  .rec-artist {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .rec-title {
    color: var(--text);
    font-size: 0.68rem;
    font-weight: 700;
  }

  .rec-artist {
    color: var(--foam);
    font-size: 0.62rem;
  }

  .now-playing {
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr);
    gap: 0.45rem 0.6rem;
    align-items: start;
    width: 100%;
    margin: 1.1rem 0 0;
    padding: 0.6rem;
    background:
      repeating-linear-gradient(
        180deg,
        rgba(255, 255, 255, 0.018) 0 2px,
        transparent 2px 4px
      ),
      rgba(12, 10, 19, 0.92);
    border: 2px solid rgba(196, 167, 231, 0.28);
    border-radius: var(--radius);
    box-shadow:
      0 14px 34px rgba(0, 0, 0, 0.5),
      inset 0 1px 0 rgba(255, 255, 255, 0.04);
    text-shadow: none;
  }

  .now-playing .label {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--gold);
    font-family: var(--font);
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    line-height: 1.2;
    text-transform: lowercase;
  }

  .cover-wrap {
    position: relative;
    width: 112px;
    height: 112px;
    aspect-ratio: 1 / 1;
  }

  .cover {
    display: block;
    width: 100%;
    height: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    background: #0a0812;
    border: 1px solid rgba(196, 167, 231, 0.25);
    border-radius: var(--radius);
  }

  .state {
    position: absolute;
    right: 6px;
    bottom: 6px;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    color: #fff;
    background: rgba(0, 0, 0, 0.82);
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-radius: 50%;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.45);
    pointer-events: none;
  }

  .state svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  .cover-empty {
    display: grid;
    place-items: center;
    color: var(--subtle);
    font-family: var(--font);
    font-size: 2rem;
  }

  .meta {
    display: flex;
    flex-direction: column;
    gap: 0.02rem;
    min-width: 0;
    min-height: 112px;
  }

  .title,
  .artist,
  .album {
    margin: 0;
    line-height: 1.2;
  }

  .title,
  .artist,
  .album {
    overflow-wrap: break-word;
    text-wrap: pretty;
  }

  .title a,
  .artist a,
  .album a {
    color: inherit;
    text-decoration: none;
  }

  .title a:hover,
  .artist a:hover,
  .album a:hover,
  .title a:focus-visible,
  .artist a:focus-visible,
  .album a:focus-visible {
    color: var(--gold);
    background: none;
    text-decoration: underline dotted;
    text-underline-offset: 3px;
  }

  .title {
    color: var(--text);
    font-size: 0.88rem;
    font-weight: 700;
    line-height: 1.2;
  }

  .artist {
    color: var(--foam);
    font-size: 0.8rem;
  }

  .album {
    color: var(--muted);
    font-size: 0.82rem;
  }

  .timeline {
    margin-top: auto;
    padding-top: 0.25rem;
  }

  .times {
    display: flex;
    justify-content: space-between;
    color: var(--foam);
    font-family: var(--font);
    font-size: 0.68rem;
    letter-spacing: 0.03em;
    line-height: 1.2;
  }

  .bar {
    height: 10px;
    margin-top: 0.15rem;
    overflow: hidden;
    background: #0a0812;
    border: 1px solid rgba(196, 167, 231, 0.25);
    border-radius: var(--radius);
  }

  .fill {
    height: 100%;
    background: repeating-linear-gradient(
      90deg,
      var(--foam) 0 7px,
      var(--pine) 7px 9px
    );
    border-radius: 1px;
    transition: width 0.25s linear;
  }

  .now-playing .empty-note {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--muted);
    font-family: var(--font);
    font-size: 0.75rem;
  }

  @media (min-width: 901px) and (max-width: 985px) {
    .likes-panel {
      margin-bottom: 0.1rem;
      padding: 0.6rem;
    }

    .likes-panel .label {
      margin-bottom: 0.1rem;
    }

    .rec-cover {
      flex-basis: 24px;
      width: 24px;
      height: 24px;
    }
  }

  @media (max-width: 600px) {
    .recommendations {
      grid-template-columns: 1fr;
    }

    .likes-panel {
      padding: 0.5rem;
    }

    .now-playing {
      --np-title: clamp(0.6rem, calc((100vw - 168px) / 19.8), 0.88rem);
      grid-template-columns: 80px minmax(0, 1fr);
      gap: 0.35rem 0.25rem;
      padding: 0.5rem;
    }

    .cover-wrap {
      width: 80px;
      height: 80px;
    }

    .state {
      right: 4px;
      bottom: 4px;
      width: 28px;
      height: 28px;
    }

    .state svg {
      width: 14px;
      height: 14px;
    }

    .meta {
      min-height: 80px;
    }

    .title {
      font-size: var(--np-title);
    }

    .artist {
      font-size: calc(var(--np-title) * 0.909);
    }

    .album {
      font-size: calc(var(--np-title) * 0.932);
    }
  }

  @media (max-width: 340px) {
    .now-playing {
      --np-title: 0.6rem;
      grid-template-columns: 96px minmax(0, 1fr);
    }

    .cover-wrap {
      width: 96px;
      height: 96px;
    }

    .meta {
      min-height: 96px;
      gap: 0;
    }

    .title,
    .artist,
    .album {
      line-height: 1.05;
    }
  }
</style>
