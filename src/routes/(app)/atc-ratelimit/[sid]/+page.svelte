<script>import { page } from '$app/state'; import Policies from '#lib/pages/ratelimit/Policies.svelte'; const { sid } = page.params;</script>
<Policies {sid} />
