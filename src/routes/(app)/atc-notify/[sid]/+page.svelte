<script>import { page } from '$app/state'; import Messages from '#lib/pages/notify/Messages.svelte'; const { sid } = page.params;</script>
<Messages {sid} />
