<script>import { page } from '$app/state'; import RunDetail from '#lib/pages/scheduler/RunDetail.svelte'; const { sid, id } = page.params;</script>
<RunDetail {sid} {id} />
