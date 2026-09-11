import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import CreditsEmail, { renderCreditEmail } from "../../emails/credits";

async function main() {
  const [, , destination, assetBaseUrl] = process.argv;
  if (!destination) {
    throw new Error("Provide an output directory for the sample email.");
  }
  const email = await renderCreditEmail({
    ...CreditsEmail.PreviewProps,
    assetBaseUrl: assetBaseUrl ?? "https://grokbot-kl.vercel.app",
  });
  await mkdir(destination, { recursive: true });
  await Promise.all([
    writeFile(path.join(destination, "credit-email.html"), email.html),
    writeFile(path.join(destination, "credit-email.txt"), email.text),
  ]);
  console.info(
    "Rendered one sample credit email. No email sent or credit assigned."
  );
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Email preview failed."
  );
  process.exitCode = 1;
});
