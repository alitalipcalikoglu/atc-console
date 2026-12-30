<script>import { page } from '$app/state'; import Queues from '#lib/pages/queue/Queues.svelte'; const { sid } = page.params;</script>
<Queues {sid} />
