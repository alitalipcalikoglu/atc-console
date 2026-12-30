<script>import { page } from '$app/state'; import IndexDetail from '#lib/pages/search/IndexDetail.svelte'; const { sid, id } = page.params;</script>
<IndexDetail {sid} {id} />
