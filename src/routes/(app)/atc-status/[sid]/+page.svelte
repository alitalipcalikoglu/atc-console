<script>import { page } from '$app/state'; import Monitors from '#lib/pages/status/Monitors.svelte'; const { sid } = page.params;</script>
<Monitors {sid} />
