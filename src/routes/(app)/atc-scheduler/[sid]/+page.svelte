<script>import { page } from '$app/state'; import Jobs from '#lib/pages/scheduler/Jobs.svelte'; const { sid } = page.params;</script>
<Jobs {sid} />
