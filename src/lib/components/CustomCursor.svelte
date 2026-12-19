<script>
  import { onMount } from 'svelte'

  let cursor
  let shown = $state(false)
  let hover = $state(false)
  let down = $state(false)

  onMount(() => {
    const fine = matchMedia('(pointer: fine)')
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let active = fine.matches && !reduce.matches
    let visible = false

    function move(event) {
      if (!active) return
      cursor.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`
      if (!visible) {
        visible = true
        shown = true
      }
      hover = event.target instanceof Element && !!event.target.closest('a, button, [role="tab"]')
    }

    function hide() {
      visible = false
      shown = false
      hover = false
      down = false
    }

    function press() {
      if (active) down = true
    }

    function release() {
      down = false
    }

    function sync() {
      active = fine.matches && !reduce.matches
      document.documentElement.classList.toggle('has-custom-cursor', active)
      if (!active) hide()
    }

    sync()
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerdown', press, { passive: true })
    document.addEventListener('pointerup', release, { passive: true })
    document.documentElement.addEventListener('pointerleave', hide)
    window.addEventListener('blur', hide)
    fine.addEventListener('change', sync)
    reduce.addEventListener('change', sync)

    return () => {
      document.documentElement.classList.remove('has-custom-cursor')
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerdown', press)
      document.removeEventListener('pointerup', release)
      document.documentElement.removeEventListener('pointerleave', hide)
      window.removeEventListener('blur', hide)
      fine.removeEventListener('change', sync)
      reduce.removeEventListener('change', sync)
    }
  })
</script>

<div
  bind:this={cursor}
  class="cursor"
  class:is-visible={shown}
  class:is-hover={hover}
  class:is-down={down}
  aria-hidden="true"
>
  <span class="dot"></span>
</div>

<style>
  .cursor {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 9999;
    opacity: 0;
    pointer-events: none;
    will-change: transform;
  }

  .cursor.is-visible {
    opacity: 1;
  }

  .dot {
    display: block;
    width: 12px;
    height: 12px;
    background: var(--rose);
    border-radius: 50%;
    box-shadow:
      0 0 8px rgba(235, 188, 186, 0.55),
      0 0 16px rgba(235, 188, 186, 0.18);
    transform: translate(-50%, -50%);
    transition:
      transform 0.16s ease,
      box-shadow 0.16s ease;
  }

  .cursor.is-hover .dot {
    box-shadow:
      0 0 12px rgba(235, 188, 186, 0.7),
      0 0 20px rgba(235, 188, 186, 0.22);
    transform: translate(-50%, -50%) scale(1.2);
  }

  .cursor.is-down .dot {
    transform: translate(-50%, -50%) scale(0.85);
  }

  :global(html.has-custom-cursor),
  :global(html.has-custom-cursor *) {
    cursor: none !important;
  }
</style>
