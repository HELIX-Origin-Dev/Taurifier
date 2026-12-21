<script lang="ts">
  // Local shell page. Wrapped apps load their target site directly in the
  // Tauri webview window; this page is the bundled fallback shown only if
  // the webview is pointed at the local frontend (e.g. during development).
  const targetUrl = import.meta.env.VITE_NATIVEFIER_TARGET_URL ?? '';
</script>

<main>
  <h1>Nativefier</h1>
  <p>
    This app wraps a website in a native window.
    {#if targetUrl}
      Target: <span class="target">{targetUrl}</span>
    {/if}
  </p>
</main>

<style>
  main {
    font-family: Tahoma, 'Trebuchet MS', Verdana, sans-serif;
    padding: 2rem;
  }
  .target {
    word-break: break-all;
  }
</style>
