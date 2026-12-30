<script>import { page } from '$app/state'; import CollectionDetail from '#lib/pages/geo/CollectionDetail.svelte'; const { sid, id } = page.params;</script>
<CollectionDetail {sid} {id} />
