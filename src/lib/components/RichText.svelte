<script>
  let { text = '' } = $props()

  const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g

  function safeHref(href) {
    if (/^(https?:\/\/|mailto:|tel:|\/|#)/.test(href)) return href
    return null
  }

  function parse(value) {
    const parts = []
    let last = 0

    for (const match of value.matchAll(LINK)) {
      if (match.index > last) {
        parts.push({ type: 'text', value: value.slice(last, match.index) })
      }

      const href = safeHref(match[2])
      if (href) {
        parts.push({ type: 'link', label: match[1], href })
      } else {
        parts.push({ type: 'text', value: match[1] })
      }

      last = match.index + match[0].length
    }

    if (last < value.length) {
      parts.push({ type: 'text', value: value.slice(last) })
    }

    return parts
  }

  let parts = $derived(parse(text))
</script>

{#each parts as part}{#if part.type === 'link'}<a href={part.href}>{part.label}</a>{:else}{part.value}{/if}{/each}
