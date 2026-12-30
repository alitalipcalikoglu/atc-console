<script>import { page } from '$app/state'; import PolicyDetail from '#lib/pages/ratelimit/PolicyDetail.svelte'; const { sid, id } = page.params;</script>
<PolicyDetail {sid} {id} />
