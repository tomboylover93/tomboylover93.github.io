<script>
  import { onMount } from 'svelte'

  let { paused = false, image = '/images/rose-pine.jpg' } = $props()

  let canvas
  let fx
  let ready = false
  let reduced = false
  let running = false
  let live = $state(false)

  async function start() {
    if (!fx || !ready || paused || reduced || document.hidden || running) return

    running = true
    try {
      await fx.start()
    } catch {
      running = false
      return
    }

    if (!ready || paused || reduced || document.hidden) {
      fx.stop()
      running = false
      return
    }

    live = true
  }

  function stop() {
    if (fx) fx.stop()
    running = false
    live = false
  }

  function sync() {
    if (!ready) return
    if (paused || reduced || document.hidden) stop()
    else start()
  }

  $effect(() => {
    paused
    sync()
  })

  onMount(() => {
    const RaindropFX = window.RaindropFX
    if (!RaindropFX) return

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    reduced = motion.matches

    const onMotionChange = () => {
      reduced = motion.matches
      sync()
    }

    try {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      fx = new RaindropFX({
        canvas,
        background: image,
        backgroundBlurSteps: 3,
        backgroundWrapMode: 'clamp',
        mist: true,
        mistColor: [0.098, 0.09, 0.141, 1],
        mistBlurStep: 4,
        mistTime: 8,
        dropletsPerSeconds: 2400,
        dropletSize: [6, 24],
        spawnInterval: [0.035, 0.07],
        spawnSize: [40, 90],
        spawnLimit: 2400,
        raindropSpecularLight: [0.77, 0.65, 0.91],
        raindropSpecularShininess: 160,
        raindropLightBump: 0.65,
      })
    } catch {
      return
    }

    const onResize = () => {
      if (!fx) return
      const width = window.innerWidth
      const height = window.innerHeight
      canvas.width = width
      canvas.height = height
      fx.resize(width, height)
    }

    ready = true
    sync()

    document.addEventListener('visibilitychange', sync)
    window.addEventListener('resize', onResize, { passive: true })
    motion.addEventListener('change', onMotionChange)

    return () => {
      ready = false
      stop()
      fx?.destroy()
      fx = null
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('resize', onResize)
      motion.removeEventListener('change', onMotionChange)
    }
  })
</script>

<div class="photo" style={`background-image: url(${image})`} aria-hidden="true"></div>
<canvas
  bind:this={canvas}
  class="rain-canvas"
  class:is-live={live}
  aria-hidden="true"
></canvas>
<div class="shade" aria-hidden="true"></div>

<style>
  .photo {
    position: fixed;
    inset: -5%;
    z-index: -3;
    pointer-events: none;
    background-size: cover;
    background-position: center;
    filter: blur(10px) brightness(0.52) saturate(0.9);
    transform: scale(1.04);
  }

  .rain-canvas {
    position: fixed;
    inset: 0;
    z-index: -2;
    width: 100%;
    height: 100%;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.4s ease;
  }

  .rain-canvas.is-live {
    opacity: 1;
  }

  .shade {
    position: fixed;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background:
      linear-gradient(
        180deg,
        rgba(16, 14, 25, 0.74) 0%,
        rgba(16, 14, 25, 0.42) 38%,
        rgba(16, 14, 25, 0.74) 100%
      ),
      radial-gradient(80% 60% at 50% 30%, transparent 38%, rgba(10, 8, 17, 0.55) 100%);
  }
</style>
