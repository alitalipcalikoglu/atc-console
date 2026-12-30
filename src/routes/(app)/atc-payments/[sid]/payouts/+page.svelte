<script>import { page } from '$app/state'; import Payouts from '#lib/pages/payments/Payouts.svelte'; const { sid } = page.params;</script>
<Payouts {sid} />
