<script>import { page } from '$app/state'; import Ledger from '#lib/pages/payments/Ledger.svelte'; const { sid } = page.params;</script>
<Ledger {sid} />
