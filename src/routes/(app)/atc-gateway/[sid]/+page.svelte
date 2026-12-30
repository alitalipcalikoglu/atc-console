<script>import { page } from '$app/state'; import Gateway from '#lib/pages/gateway/Gateway.svelte'; const { sid } = page.params;</script>
<Gateway {sid} />
