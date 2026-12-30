<script>import { page } from '$app/state'; import FileDetail from '#lib/pages/media/FileDetail.svelte'; const { sid, id } = page.params;</script>
<FileDetail {sid} {id} />
