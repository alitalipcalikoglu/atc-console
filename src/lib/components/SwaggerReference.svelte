<script>
  import { t } from '#lib/client/i18n.svelte.js';
  import { onMount } from 'svelte';
  import { swaggerOptions } from '#lib/client/swagger-config.js';

  /** @type {{ document: Record<string, unknown> }} */
  let { document } = $props();
  let host = $state(/** @type {HTMLDivElement|null} */ (null));
  let failed = $state(false);
  let ready = $state(false);

  onMount(() => {
    if (!host) return;
    let active = true;
    Promise.all([
      import('swagger-ui-dist/swagger-ui-es-bundle.js'),
      import('swagger-ui-dist/swagger-ui.css'),
    ]).then(([{ default: SwaggerUI }]) => {
      if (active && host) {
        // The page already has its h1 (the app bar title); the renderer's title becomes an h2.
        observer = new MutationObserver(() => demoteHeadings(/** @type {HTMLDivElement} */ (host)));
        observer.observe(host, { childList: true, subtree: true });
        SwaggerUI(swaggerOptions(document, host));
        ready = true;
      }
    }).catch(() => {
      if (active) failed = true;
    });
    return () => {
      active = false;
      observer?.disconnect();
      // The nodes removed here were rendered by Swagger UI, not by Svelte.
      // eslint-disable-next-line svelte/no-dom-manipulating
      host?.replaceChildren();
    };
  });
  /** @type {MutationObserver|undefined} */
  let observer;
  /** @param {HTMLElement} root */
  function demoteHeadings(root) {
    for (const h1 of root.querySelectorAll('h1')) {
      const h2 = window.document.createElement('h2');
      for (const { name, value } of h1.attributes) h2.setAttribute(name, value);
      h2.append(...h1.childNodes);
      h1.replaceWith(h2);
    }
  }
</script>

{#if failed}<p class="reference-error" role="alert">{t('apiDocs.rendererFailed')}</p>{/if}
<div class="reference" bind:this={host} aria-busy={!failed && !ready}></div>

<style>
  .reference { min-width: 0; overflow: hidden; }
  .reference-error { margin: 20px; color: var(--danger); }
  .reference :global(.swagger-ui) { color: var(--text); font-family: inherit; }
  .reference :global(.swagger-ui .wrapper) { max-width: none; padding: 0 16px 20px; }
  .reference :global(.swagger-ui .info) { margin: 24px 0; }
  .reference :global(.swagger-ui .info .title),
  .reference :global(.swagger-ui .info p),
  .reference :global(.swagger-ui .info li),
  .reference :global(.swagger-ui .opblock-tag),
  .reference :global(.swagger-ui .opblock-description-wrapper p),
  .reference :global(.swagger-ui .opblock-external-docs-wrapper p),
  .reference :global(.swagger-ui .opblock-title_normal p),
  .reference :global(.swagger-ui .parameter__name),
  .reference :global(.swagger-ui .parameter__type),
  .reference :global(.swagger-ui .response-col_status),
  .reference :global(.swagger-ui .responses-inner h4),
  .reference :global(.swagger-ui .responses-inner h5),
  .reference :global(.swagger-ui .model-title),
  .reference :global(.swagger-ui .model),
  .reference :global(.swagger-ui table thead tr td),
  .reference :global(.swagger-ui table thead tr th) { color: var(--text); font-family: inherit; }
  .reference :global(.swagger-ui .opblock-tag) { border-color: var(--border); }
  .reference :global(.swagger-ui .scheme-container),
  .reference :global(.swagger-ui section.models) { background: var(--surface); box-shadow: none; border-color: var(--border); }
  .reference :global(.swagger-ui input[type=text]) { background: var(--surface); border-color: var(--border-strong); color: var(--text); }
  .reference :global(.swagger-ui .topbar),
  .reference :global(.swagger-ui .authorization__btn),
  .reference :global(.swagger-ui .authorize),
  .reference :global(.swagger-ui .try-out),
  .reference :global(.swagger-ui .execute-wrapper) { display: none !important; }
  .reference :global(.swagger-ui a) { color: var(--accent); }
  .reference :global(.swagger-ui svg) { fill: currentColor; }
  @media (max-width: 700px) {
    .reference :global(.swagger-ui .wrapper) { padding: 0 8px 16px; }
    .reference :global(.swagger-ui .opblock .opblock-summary-operation-id) { display: none; }
    .reference :global(.swagger-ui .opblock-summary-path) { max-width: 54vw; }
    .reference :global(.swagger-ui .info .title) { font-size: 1.5rem; }
  }
</style>
