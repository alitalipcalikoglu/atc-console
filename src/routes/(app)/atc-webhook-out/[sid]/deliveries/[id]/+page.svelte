<script>import { page } from '$app/state'; import DeliveryDetail from '#lib/pages/webhook/DeliveryDetail.svelte'; const { sid, id } = page.params;</script>
<DeliveryDetail {sid} {id} />
