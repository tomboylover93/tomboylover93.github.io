<script>
  let { id = '', children, ...rest } = $props()
</script>

<section {id} class="section" {...rest}>
  {@render children?.()}
</section>
