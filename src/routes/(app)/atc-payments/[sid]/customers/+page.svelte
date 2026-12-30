<script>import { page } from '$app/state'; import Customers from '#lib/pages/payments/Customers.svelte'; const { sid } = page.params;</script>
<Customers {sid} />
