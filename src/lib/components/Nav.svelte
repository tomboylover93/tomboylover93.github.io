<script>
  let { tabs = [], active = '', onselect = () => {} } = $props()
  let tabEls = $state([])

  function onkeydown(event, index) {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()

    let next = index
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = tabs.length - 1

    onselect(tabs[next].id)
    tabEls[next]?.focus()
  }
</script>

<nav class="tabs-nav" aria-label="Sections">
  <div class="tabs" role="tablist" aria-label="Site sections">
    {#each tabs as tab, index (tab.id)}
      <button
        bind:this={tabEls[index]}
        id="tab-{tab.id}"
        class="tab"
        type="button"
        role="tab"
        aria-selected={active === tab.id}
        aria-controls={tab.id}
        tabindex={active === tab.id ? 0 : -1}
        onclick={() => onselect(tab.id)}
        onkeydown={(event) => onkeydown(event, index)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
</nav>
