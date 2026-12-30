<script>import { page } from '$app/state'; import ExportDetail from '#lib/pages/export/ExportDetail.svelte'; const { sid, id } = page.params;</script>
<ExportDetail {sid} {id} />
