<script>import { page } from '$app/state'; import Subscriptions from '#lib/pages/webhook/Subscriptions.svelte'; const { sid } = page.params;</script>
<Subscriptions {sid} />
