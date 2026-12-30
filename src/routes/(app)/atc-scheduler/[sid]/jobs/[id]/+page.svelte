<script>import { page } from '$app/state'; import JobDetail from '#lib/pages/scheduler/JobDetail.svelte'; const { sid, id } = page.params;</script>
<JobDetail {sid} {id} />
