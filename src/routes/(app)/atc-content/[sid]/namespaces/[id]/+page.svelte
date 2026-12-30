<script>import { page } from '$app/state'; import NamespaceDetail from '#lib/pages/content/NamespaceDetail.svelte'; const { sid, id } = page.params;</script>
<NamespaceDetail {sid} {id} />
