<script>import { page } from '$app/state'; import UserDetail from '#lib/pages/auth/UserDetail.svelte'; const { sid, id } = page.params;</script>
<UserDetail {sid} {id} />
