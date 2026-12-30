<script>import { page } from '$app/state'; import CustomerDetail from '#lib/pages/payments/CustomerDetail.svelte'; const { sid, id } = page.params;</script>
<CustomerDetail {sid} {id} />
