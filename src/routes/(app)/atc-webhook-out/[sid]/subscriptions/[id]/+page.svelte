<script>import { page } from '$app/state'; import SubscriptionDetail from '#lib/pages/webhook/SubscriptionDetail.svelte'; const { sid, id } = page.params;</script>
<SubscriptionDetail {sid} {id} />
