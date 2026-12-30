<script>import { page } from '$app/state'; import MonitorDetail from '#lib/pages/status/MonitorDetail.svelte'; const { sid, id } = page.params;</script>
<MonitorDetail {sid} {id} />
