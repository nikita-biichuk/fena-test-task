interface Closable {
  close(): Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 8000;

/** Closes the app on SIGTERM or SIGINT and exits with code 0 after a clean close. */
// Nest's own shutdown hooks re-raise the signal instead, which gives a non zero exit code.
// A close that hangs (an open request, a stuck hook) is cut off after `timeoutMs`, so the
// process still exits before an orchestrator would SIGKILL it. A second signal is ignored.
export function registerGracefulShutdown(app: Closable, timeoutMs = DEFAULT_TIMEOUT_MS): void {
  let closing = false;

  const shutdown = (): void => {
    if (closing) return;
    closing = true;
    setTimeout(() => process.exit(1), timeoutMs).unref();
    app.close().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
