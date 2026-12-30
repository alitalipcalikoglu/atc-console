<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Snippet } from 'svelte';
  import { page } from '$app/state';
  import Shell from '#lib/components/Shell.svelte';
  import { pwa } from '#lib/client/pwa.svelte.js';
  import { services } from '#lib/client/services.svelte.js';
  import { t } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  import { SAMPLES } from '#lib/pages/render/starter.js';
  import { version } from '$app/env';

  let { children }: { children: Snippet } = $props();
  let updateToast = 0;
  // A dismissed "new version" toast stays dismissed while this version runs; the next version shows it again.
  const DISMISSED_KEY = 'console.updateDismissed';
  const dismissedForThisVersion = () => { try { return localStorage.getItem(DISMISSED_KEY) === version; } catch { return false; } };
  const rememberDismissed = () => { try { localStorage.setItem(DISMISSED_KEY, version); } catch { /* storage unavailable */ } };

  onMount(() => {
    services.load().catch((error) => toasts.error(error));
    // Leaving the signed-in area (sign-out, expired session) drops per-session client data.
    return () => { services.reset(); SAMPLES.clear(); };
  });
  $effect(() => {
    const ready = pwa.updateReady;
    // Toast calls read the toast list; untracked so the effect depends on updateReady only.
    untrack(() => {
      if (updateToast) {
        toasts.dismiss(updateToast);
        updateToast = 0;
      }
      if (ready && !dismissedForThisVersion()) {
        updateToast = toasts.info(t('common.updateAvailable'), {
          sticky: true,
          action: { label: t('common.reload'), run: () => pwa.applyUpdate() },
          onDismiss: () => { if (!pwa.reloadForUpdate) rememberDismissed(); },
        });
      }
    });
    return () => {
      // Navigation re-runs the effect; the toast is only re-shown, not counted as dismissed by the person.
      if (updateToast) { const id = updateToast; updateToast = 0; toasts.items = toasts.items.filter((toast) => toast.id !== id); }
    };
  });
</script>

<!-- A page belongs to one path: another service instance or another record gets a fresh one, so no row, draft, dialog or
     pending answer of the previous one can act on it. Query-string changes keep the page. -->
<Shell>{#key page.url.pathname}{@render children()}{/key}</Shell>
