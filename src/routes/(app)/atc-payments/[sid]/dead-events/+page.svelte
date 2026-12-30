<script>import { page } from '$app/state'; import DeadEvents from '#lib/pages/outbox/DeadEvents.svelte'; const { sid } = page.params;</script>
<DeadEvents {sid} type="atc-payments" />
