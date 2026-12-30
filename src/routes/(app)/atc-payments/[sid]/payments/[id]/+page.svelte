<script>import { page } from '$app/state'; import PaymentDetail from '#lib/pages/payments/PaymentDetail.svelte'; const { sid, id } = page.params;</script>
<PaymentDetail {sid} {id} />
