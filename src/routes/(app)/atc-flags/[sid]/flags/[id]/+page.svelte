<script>import { page } from '$app/state'; import FlagDetail from '#lib/pages/flags/FlagDetail.svelte'; const { sid, id } = page.params;</script>
<FlagDetail {sid} {id} />
