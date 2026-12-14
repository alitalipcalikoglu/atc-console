/** Which scheduler runs an operator may cancel; the scheduler's own states are pending, running, retrying, succeeded, failed, skipped, cancelled. */
export class SchedulerRuns {
  /** A pending or retrying run ends at once; a running one is asked to stop (the worker aborts the call) unless it was already asked. @param {{ status: string, cancelRequested?: boolean }|null|undefined} run */
  static cancellable(run) {
    if (!run) return false;
    return run.status === 'pending' || run.status === 'retrying' || (run.status === 'running' && !run.cancelRequested);
  }
}
