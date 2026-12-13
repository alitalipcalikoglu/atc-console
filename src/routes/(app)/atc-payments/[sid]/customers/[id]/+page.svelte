<script>import { page } from '$app/state'; import CustomerDetail from '#lib/pages/payments/CustomerDetail.svelte';</script>
<CustomerDetail sid={page.params.sid} id={page.params.id} />
