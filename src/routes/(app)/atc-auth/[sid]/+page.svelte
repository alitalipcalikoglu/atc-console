<script>import { page } from '$app/state'; import Users from '#lib/pages/auth/Users.svelte'; const { sid } = page.params;</script>
<Users {sid} />
