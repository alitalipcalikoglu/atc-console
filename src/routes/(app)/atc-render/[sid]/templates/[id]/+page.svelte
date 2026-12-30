<script>import { page } from '$app/state'; import TemplateDetail from '#lib/pages/render/TemplateDetail.svelte'; const { sid, id } = page.params;</script>
<TemplateDetail {sid} {id} />
