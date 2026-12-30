<script>import { page } from '$app/state'; import Backups from '#lib/pages/backup/Backups.svelte'; const { sid } = page.params;</script>
<Backups {sid} />
