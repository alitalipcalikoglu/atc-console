<script>import { page } from '$app/state'; import RenderDetail from '#lib/pages/render/RenderDetail.svelte'; const { sid, id } = page.params;</script>
<RenderDetail {sid} {id} />
