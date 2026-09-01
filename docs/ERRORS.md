# Errors and lessons

- **2026-09-01 — Node 24 on Windows crashed with `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` (exit 127) after `process.exit()`.** Cause: exiting while a keep-alive fetch socket was still open. Fix: `buy-slipwatch.mjs` sets `process.exitCode` and returns from `main()` instead.
- **2026-09-01 — DashClaw API fields are snake_case (`declared_goal`, `action_type`, `risk_score`).** The older `governed-paid-spend-demo.mjs` sends camelCase and some fields are silently dropped. New scripts use snake_case.
