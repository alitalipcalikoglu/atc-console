<script>import { page } from '$app/state'; import LinkDetail from '#lib/pages/shortlink/LinkDetail.svelte'; const { sid, id } = page.params;</script>
<LinkDetail {sid} {id} />
