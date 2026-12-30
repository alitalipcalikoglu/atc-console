<script>import { page } from '$app/state'; import Payments from '#lib/pages/payments/Payments.svelte'; const { sid } = page.params;</script>
<Payments {sid} />
