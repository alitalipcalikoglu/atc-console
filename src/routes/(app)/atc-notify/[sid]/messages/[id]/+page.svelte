<script>import { page } from '$app/state'; import MessageDetail from '#lib/pages/notify/MessageDetail.svelte'; const { sid, id } = page.params;</script>
<MessageDetail {sid} {id} />
