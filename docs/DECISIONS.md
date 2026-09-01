# Decisions

- **2026-09-01 — Mode C: the x402 buyer pays from the AgentCash wallet, the TreasuryClaw wallet receives.** `scripts/buy-slipwatch.mjs` reads `~/.agentcash/wallet.json` unless `X402_BUYER_KEY` is set. x402's exact-EVM scheme is gasless for the payer (EIP-3009; the facilitator pays gas), so the spend wallet never needs ETH.
- **2026-09-01 — Spend is declared as `action_type: spend`, not `api`.** DashClaw's "real-money spend requires human approval of the exact amount" policy matches on the spend family; declaring `api` dodged it. The buyer's `declared_goal` carries the exact amount so approval binds to it.
- **2026-09-01 — Client-side price cap is a `PaymentPolicy`, not a post-check.** `src/x402-cap.js` filters 402 requirements above `SLIPWATCH_MAX_USD` before signing, so the wallet cannot sign for more than the approved amount even if the seller changes price.
