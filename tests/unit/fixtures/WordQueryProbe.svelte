<script>
  import { useWordQuery } from '$lib/word-query';

  let { onrestore, onready } = $props();
  onready(useWordQuery((word) => onrestore(word)));
</script>
