import { reconcileRazorpayWindow } from "../src/lib/reconciliation";

async function main() {
  const report = await reconcileRazorpayWindow({ hoursBack: 24 });
  console.log(JSON.stringify(report, null, 2));
  if (!report.isClean) {
    process.exitCode = 2;
  }
}

main().catch((error: unknown) => {
  console.error(
    "Reconciliation failed:",
    error instanceof Error ? error.message : String(error)
  );
  process.exit(1);
});
