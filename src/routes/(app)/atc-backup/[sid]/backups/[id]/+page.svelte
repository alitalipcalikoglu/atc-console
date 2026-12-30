<script>import { page } from '$app/state'; import BackupDetail from '#lib/pages/backup/BackupDetail.svelte'; const { sid, id } = page.params;</script>
<BackupDetail {sid} {id} />
