/**
 * Governed x402 buyer for Slipwatch. DashClaw guard -> human approval of the
 * exact amount -> x402 paid POST, capped client-side -> outcome recorded.
 *
 *   node --env-file=.env scripts/buy-slipwatch.mjs [url] [--execute]
 *
 * Without --execute: runs the guard and prints the decision only.
 * Env: DASHCLAW_BASE_URL, DASHCLAW_API_KEY, X402_BUYER_KEY (optional; defaults to ~/.agentcash/wallet.json),
 *      SLIPWATCH_URL, SLIPWATCH_MAX_USD (default 0.02).
 */
import { DashClaw } from 'dashclaw';
import { privateKeyToAccount } from 'viem/accounts';
import { wrapFetchWithPaymentFromConfig, decodePaymentResponseHeader } from '@x402/fetch';
import { ExactEvmScheme } from '@x402/evm';
import config from '../dashclaw-config.json' with { type: 'json' };
import { capUsd } from '../src/x402-cap.js';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

async function main() {
  const url = process.argv.find((a) => a.startsWith('http')) ?? process.env.SLIPWATCH_URL ?? 'http://localhost:3000/api/risks';
  const execute = process.argv.includes('--execute');
  const maxUsd = Number(process.env.SLIPWATCH_MAX_USD ?? '0.02');
  const profile = {
    name: '2631 Kramer Ln podium',
    lat: 30.3943,
    lon: -97.7195,
    locationLabel: 'Austin, TX',
    trades: ['concrete', 'crane', 'framing'],
    materials: ['lumber', 'steel', 'concrete'],
    portal: 'austin',
    permitNumbers: ['2026-112061'],
  };

  const dc = new DashClaw({
    baseUrl: process.env.DASHCLAW_BASE_URL,
    apiKey: process.env.DASHCLAW_API_KEY,
    agentId: config.agentId,
  });

  const declared_goal = `Pay $${maxUsd.toFixed(2)} USDC via x402 to Slipwatch ${url} for one construction delay brief`;
  const common = {
    action_type: 'spend',
    declared_goal,
    risk_score: 30,
    reversible: false,
    target: url,
    systems_touched: ['x402', 'base-usdc'],
  };

  console.log(`[buyer] dashclaw ${dc.baseUrl} agent ${config.agentId}`);
  const guard = await dc.guard({
    ...common,
    act: { kind: 'http', request: { method: 'POST', url, body_excerpt: JSON.stringify(profile).slice(0, 200) } },
  });
  console.log(`[buyer] guard decision=${guard.decision} risk=${guard.risk_score} policies=${JSON.stringify(guard.matched_policies ?? [])}`);
  if (guard.decision === 'block') { process.exitCode = 2; return; }
  if (!execute) {
    console.log('[buyer] dry run. Pass --execute to record the action, wait for approval, and pay.');
    { process.exitCode = 0; return; }
  }

  const needsApproval = guard.decision === 'require_approval';
  const created = await dc.createAction({
    ...common,
    ...(needsApproval && { status: 'pending_approval' }),
    input_summary: JSON.stringify(profile),
    metadata: { spend_rail: 'x402_usdc', max_usd: maxUsd, guard_decision_id: guard.decision_id },
  });
  const action = created.action ?? created;
  console.log(`[buyer] action ${action.action_id} status=${action.status}`);
  if (needsApproval) {
    console.log(`[buyer] approve in DashClaw: ${dc.baseUrl}/approvals`);
    await dc.waitForApproval(action.action_id, { timeout: 15 * 60 * 1000 });
    console.log('[buyer] approved');
  }

  // Buyer key: X402_BUYER_KEY, else the AgentCash spend wallet. The TreasuryClaw wallet is the receiving side. x402 is gasless for the payer, no ETH needed.
  const buyerKey = process.env.X402_BUYER_KEY ?? JSON.parse(readFileSync(`${homedir()}/.agentcash/wallet.json`, 'utf8')).privateKey;
  const account = privateKeyToAccount(buyerKey);
  const fetchWithPayment = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: 'eip155:*', client: new ExactEvmScheme(account) }],
    policies: [capUsd(maxUsd)],
  });

  let outcome = 'completed';
  let result = {};
  try {
    const res = await fetchWithPayment(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(profile),
    });
    const header = res.headers.get('payment-response') ?? res.headers.get('x-payment-response');
    const settlement = header ? decodePaymentResponseHeader(header) : null;
    const body = await res.json();
    result = { status: res.status, tx: settlement?.transaction ?? null, risks: body.risks?.length ?? null, sources: body.sources };
    if (!res.ok) outcome = 'failed';
    console.log(`[buyer] paid from ${account.address} status=${res.status} tx=${result.tx} risks=${result.risks}`);
  } catch (err) {
    outcome = 'failed';
    result = { error: String(err.message ?? err) };
    console.error(`[buyer] payment failed: ${result.error}`);
  }
  await dc.updateOutcome(action.action_id, { status: outcome, output_summary: JSON.stringify(result).slice(0, 1000) });
  console.log(`[buyer] recorded ${outcome} on ${action.action_id}`);
  { process.exitCode = outcome === 'completed' ? 0 : 1; return; }
}

await main();
