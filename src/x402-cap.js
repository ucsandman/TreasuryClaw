/**
 * x402 PaymentPolicy: drop any payment requirement above maxUsd so the client
 * can never sign for more than the operator approved. USDC has 6 decimals.
 */
export function capUsd(maxUsd) {
  const maxUnits = BigInt(Math.round(maxUsd * 1e6));
  return (_version, requirements) =>
    requirements.filter((r) => BigInt(r.amount) <= maxUnits);
}
