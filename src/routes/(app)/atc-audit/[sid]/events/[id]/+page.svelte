<script>import { page } from '$app/state'; import EventDetail from '#lib/pages/audit/EventDetail.svelte'; const { sid, id } = page.params;</script>
<EventDetail {sid} {id} />
