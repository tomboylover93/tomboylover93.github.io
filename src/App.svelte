<script>
  import { onMount } from 'svelte'
  import RaindropBackdrop from './lib/components/RaindropBackdrop.svelte'
  import CustomCursor from './lib/components/CustomCursor.svelte'
  import Nav from './lib/components/Nav.svelte'
  import Section from './lib/components/Section.svelte'
  import NowPlaying from './lib/components/NowPlaying.svelte'
  import RichText from './lib/components/RichText.svelte'
  import { NOW_PLAYING_URL, YTMUSIC_LINKS_URL } from './lib/config.js'
  import content from './lib/content.json'

  const tabs = content.nav

  let active = $state(tabs[0]?.id ?? 'home')
  let visited = $state(
    Object.fromEntries(tabs.map((tab, index) => [tab.id, index === 0])),
  )
  let rain = $state(true)
  let copied = $state('')

  async function copyValue(value, label) {
    try {
      await navigator.clipboard.writeText(value)
      copied = label
      setTimeout(() => {
        if (copied === label) copied = ''
      }, 1500)
    } catch {
      copied = ''
    }
  }

  function selectTab(id) {
    if (!tabs.some((tab) => tab.id === id)) return
    active = id
    visited[id] = true

    if (location.hash !== `#${id}`) {
      history.pushState(null, '', `#${id}`)
    }
  }

  function syncFromHash() {
    const id = location.hash.slice(1) || 'home'
    if (!tabs.some((tab) => tab.id === id)) return
    active = id
    visited[id] = true
  }

  function toggleRain() {
    rain = !rain
    localStorage.setItem('rain', rain ? 'on' : 'off')
  }

  onMount(() => {
    rain = localStorage.getItem('rain') !== 'off'

    syncFromHash()
    window.addEventListener('popstate', syncFromHash)
    window.addEventListener('hashchange', syncFromHash)

    return () => {
      window.removeEventListener('popstate', syncFromHash)
      window.removeEventListener('hashchange', syncFromHash)
    }
  })
</script>

<RaindropBackdrop paused={!rain || active === 'funstuff'} />
<CustomCursor />

<div class="page">
  <header class="masthead">
    <div class="brand">
      <h1>{content.site.name}</h1>
    </div>

    <div class="controls">
      <button
        class="rain-toggle"
        type="button"
        onclick={toggleRain}
        aria-pressed={rain}
        aria-label={rain ? 'Turn rain background off' : 'Turn rain background on'}
        title={rain ? 'Turn rain background off' : 'Turn rain background on'}
      >
        <svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">
          <g class="drop">
            <rect x="5" y="0" width="2" height="1" />
            <rect x="4" y="1" width="4" height="2" />
            <rect x="3" y="3" width="6" height="1" />
            <rect x="2" y="4" width="8" height="1" />
            <rect x="1" y="5" width="10" height="1" />
            <rect x="0" y="6" width="12" height="4" />
            <rect x="1" y="10" width="10" height="1" />
            <rect x="2" y="11" width="8" height="1" />
          </g>
          <g class="slash">
            <rect x="1" y="10" width="1" height="1" />
            <rect x="2" y="9" width="1" height="1" />
            <rect x="3" y="8" width="1" height="1" />
            <rect x="4" y="7" width="1" height="1" />
            <rect x="5" y="6" width="1" height="1" />
            <rect x="6" y="5" width="1" height="1" />
            <rect x="7" y="4" width="1" height="1" />
            <rect x="8" y="3" width="1" height="1" />
            <rect x="9" y="2" width="1" height="1" />
            <rect x="10" y="1" width="1" height="1" />
          </g>
        </svg>
      </button>
    </div>
  </header>

  <Nav {tabs} {active} onselect={selectTab} />

  <main class="content">
    {#if visited.home}
      <Section
        id="home"
        role="tabpanel"
        aria-labelledby="tab-home"
        tabindex="0"
        hidden={active !== 'home'}
      >
        <div class="home-layout">
          <div class="profile-spot">
            <img src={content.home.profileImage} alt={content.home.profileAlt} />
          </div>
          <div class="home-text">
            <h2>{content.home.headline}</h2>
            <p class="lede"><RichText text={content.home.intro} /></p>
          </div>

          <div class="home-player">
            <NowPlaying
              endpoint={NOW_PLAYING_URL}
              linksEndpoint={YTMUSIC_LINKS_URL}
              heading={content.home.nowPlaying.heading}
              idleText={content.home.nowPlaying.idle}
              unavailableText={content.home.nowPlaying.unavailable}
              likesHeading={content.home.likes.heading}
              likes={content.home.likes.songs}
            />
          </div>
        </div>
      </Section>
    {/if}

    {#if visited.about}
      <Section
        id="about"
        role="tabpanel"
        aria-labelledby="tab-about"
        tabindex="0"
        hidden={active !== 'about'}
      >
        <h2>{content.about.heading}</h2>
        {#each content.about.paragraphs as paragraph}
          <p><RichText text={paragraph} /></p>
        {/each}
      </Section>
    {/if}

    {#if visited.contact}
      <Section
        id="contact"
        role="tabpanel"
        aria-labelledby="tab-contact"
        tabindex="0"
        hidden={active !== 'contact'}
      >
        <h2>{content.contact.heading}</h2>
        <ul class="links">
          {#each content.contact.links as link}
            <li>
              {#if link.url}
                <a class="link-row" href={link.url}>
                  <span class="link-label">{link.label}</span>
                  <span class="link-value">{link.value}</span>
                </a>
              {:else if link.copy}
                <div class="link-row link-row--static">
                  <span class="link-label">{link.label}</span>
                  <button
                    class="copy-btn"
                    type="button"
                    onclick={() => copyValue(link.value, link.label)}
                    aria-label={`Copy ${link.label} username`}
                  >
                    {link.value}
                  </button>
                </div>
              {:else}
                <span class="link-row">
                  <span class="link-label">{link.label}</span>
                  <span class="link-value">{link.value}</span>
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      </Section>
    {/if}

    {#if visited.funstuff}
      <Section
        id="funstuff"
        role="tabpanel"
        aria-labelledby="tab-funstuff"
        tabindex="0"
        hidden={active !== 'funstuff'}
      >
        <h2>{content.funStuff.heading}</h2>

        <div class="emulator">
          <iframe
            src={content.funStuff.iframeUrl}
            title={content.funStuff.iframeTitle}
            loading="lazy"
            allow="gamepad; autoplay"
            referrerpolicy="no-referrer"
          ></iframe>
        </div>

        {#each content.funStuff.description as paragraph}
          <p><RichText text={paragraph} /></p>
        {/each}

        <h3>{content.funStuff.howToHeading}</h3>
        <ol>
          {#each content.funStuff.steps as step}
            <li>{step}</li>
          {/each}
        </ol>
      </Section>
    {/if}
  </main>

  <footer class="footer">
    <p>
      {content.footer.creditLabel}<a href={content.footer.creditUrl}>{content.footer.creditName}</a>
    </p>
  </footer>
</div>
