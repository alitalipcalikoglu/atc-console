<script>import { page } from '$app/state'; import QueueDetail from '#lib/pages/queue/QueueDetail.svelte'; const { sid, id } = page.params;</script>
<QueueDetail {sid} {id} />
