import React from "react";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  render,
  Section,
  Text,
  toPlainText,
} from "react-email";
import { CreditBalanceExample } from "./credit-balance-example";
import { emailCornerRadius, emailDarkStyles } from "./theme";
import { TrialCard } from "./trial-card";

/**
 * One template, two kinds of grant — which is what the body below already
 * expressed: `redeemUrl` renders the button and hides the code, and only its
 * absence falls back to printing the code for the guest to paste.
 *
 * The union says the same thing in the type, so the one combination the body
 * cannot render — neither a code nor a link — is unrepresentable:
 *
 *   { code }              a unique code from the pool, no redeem URL configured
 *   { code, redeemUrl }   that code, wrapped in a per-code redeem URL
 *   { redeemUrl }         the shared event link, which has no code at all
 */
export type CreditEmailInput = {
  firstName: string;
  eventName: string;
  assetBaseUrl?: string;
} & (
  | { code: string; redeemUrl?: string }
  | { code?: undefined; redeemUrl: string }
);

const fontFamily =
  '"Universal Sans Display", "Universal Sans Display Trial 400", "Helvetica Neue", Helvetica, Arial, sans-serif';
const paragraph = {
  color: "#50504c",
  fontSize: "16px",
  lineHeight: "24px",
  margin: "0 0 16px",
};
const small = {
  color: "#969690",
  fontSize: "12px",
  lineHeight: "20px",
  margin: "0",
};
const sectionHeading = {
  color: "#171717",
  fontSize: "22px",
  fontWeight: 400,
  lineHeight: "28px",
  margin: "0 0 16px",
};
const resourceLink = {
  color: "#171717",
  textDecoration: "underline",
  textUnderlineOffset: "3px",
};
const setupUrl = "https://cursor.com/bot/onboarding?product=grok-bot";
const dashboardUrl = "https://cursor.com/dashboard";
const spendingUrl = "https://cursor.com/dashboard/spending";
const previewText =
  "Redeem your credits and start using Grok Bot. Enjoy the meetup!";

export default function CreditsEmail({
  firstName,
  code,
  redeemUrl,
  assetBaseUrl = "https://grokbot-kl.vercel.app",
}: CreditEmailInput) {
  const name = firstName.replace(/\s+/gu, " ").trim() || "there";
  return (
    <Html lang="en">
      <Head>
        <meta content="light dark" name="color-scheme" />
        <meta content="light dark" name="supported-color-schemes" />
        <style>{`
          ${emailDarkStyles}
          @font-face {
            font-family: "Universal Sans Display";
            src: local("Universal Sans Display"), local("Universal Sans Display Trial 400");
            font-weight: 400;
          }
          @media only screen and (max-width: 600px) {
            .email-shell > tbody > tr > td { padding: 0 !important; }
            .email-content > tbody > tr > td { padding-left: 24px !important; padding-right: 24px !important; }
            .email-heading { font-size: 36px !important; line-height: 40px !important; }
            .email-brand { font-size: 25px !important; line-height: 32px !important; }
          }
        `}</style>
      </Head>
      <Preview>{previewText}</Preview>
      <Body
        className="email-body"
        style={{
          backgroundColor: "#eae9e5",
          fontFamily,
          margin: 0,
          padding: 0,
        }}
      >
        <Section className="email-shell" style={{ padding: "40px 16px" }}>
          <Container
            style={{
              backgroundColor: "#000000",
              color: "#f4f4ef",
              margin: "0 auto",
              maxWidth: "640px",
              width: "100%",
            }}
          >
            <Section
              className="email-content"
              style={{ padding: "32px 40px 16px" }}
            >
              <Text
                className="email-brand"
                style={{
                  color: "#f4f4ef",
                  fontSize: "28px",
                  fontWeight: 400,
                  letterSpacing: "-0.4px",
                  lineHeight: "32px",
                  margin: 0,
                }}
              >
                Grok Bot
                <br />
                <span style={{ color: "#969690" }}>Kuala Lumpur Meetup</span>
              </Text>
            </Section>
            <Img
              alt="A silver Grok Bot and a little teal companion, with dithered shading."
              height={397}
              src={`${assetBaseUrl}/email/grokbot-bayer.png`}
              style={{
                border: 0,
                display: "block",
                height: "auto",
                maxWidth: "640px",
                width: "100%",
              }}
              width={640}
            />
            <Section
              className="email-content email-main"
              style={{ backgroundColor: "#ffffff", padding: "40px" }}
            >
              <Heading
                className="email-heading"
                style={{
                  color: "#171717",
                  fontFamily,
                  fontSize: "44px",
                  fontWeight: 400,
                  letterSpacing: "-1.4px",
                  lineHeight: "48px",
                  margin: "0 0 24px",
                }}
              >
                Bring a task to hand off.
              </Heading>
              <Text
                className="email-greeting"
                style={{ ...paragraph, color: "#171717" }}
              >
                {`Hey ${name},`}
              </Text>
              <Text className="email-paragraph" style={paragraph}>
                Welcome to the Grok Bot meetup in Kuala Lumpur.
              </Text>
              <Text className="email-paragraph" style={paragraph}>
                Your Grok Bot credits are ready.
              </Text>
              <Hr
                className="email-divider"
                style={{
                  border: 0,
                  borderTop: "1px solid #deded9",
                  margin: "32px 0",
                }}
              />
              {/* Only the code path needs the trial walkthrough: a code has to
                  be redeemed against an active trial account. Shared-link
                  guests (the first 150) skip straight to the button.
                  Gated on `code`, NOT on `redeemUrl` — a code grant normally
                  has a redeem URL too (CREDIT_REDEEM_URL wraps the code), so
                  keying off the URL would hide these steps in production. */}
              {code ? (
                <>
                  <Heading as="h2" style={sectionHeading}>
                    Set up Grok Bot
                  </Heading>
                  <Text className="email-paragraph" style={paragraph}>
                    <Link href={setupUrl} style={resourceLink}>
                      Get started with Grok Bot
                    </Link>{" "}
                    and choose Sign in with Cursor or Create an account.
                  </Text>
                  <Text className="email-paragraph" style={paragraph}>
                    Next, choose Activate Trial and enter your card details.
                  </Text>
                  <TrialCard />
                  <Text
                    className="email-paragraph"
                    style={{ ...paragraph, marginBottom: "32px" }}
                  >
                    Then click{" "}
                    <Link href={dashboardUrl} style={resourceLink}>
                      Return to Dashboard
                    </Link>{" "}
                    at the bottom of the page.
                  </Text>
                </>
              ) : null}
              <Heading as="h2" style={sectionHeading}>
                Redeem your credits
              </Heading>
              <Text className="email-paragraph" style={paragraph}>
                Once your trial is active, redeem your credits below.
              </Text>
              {redeemUrl ? (
                <Section
                  className="email-cta"
                  style={{ margin: "0 0 32px", textAlign: "center" }}
                >
                  <Button
                    className="email-redeem"
                    href={redeemUrl}
                    style={{
                      backgroundColor: "#171717",
                      borderRadius: emailCornerRadius,
                      color: "#ffffff",
                      fontSize: "16px",
                      fontWeight: 400,
                      lineHeight: "20px",
                      padding: "16px 24px",
                      textDecoration: "none",
                    }}
                  >
                    Redeem your credits
                  </Button>
                </Section>
              ) : null}
              {redeemUrl ? null : (
                <>
                  <Text style={{ ...small, textAlign: "center" }}>
                    Your Grok Bot credit code
                  </Text>
                  <Text
                    className="email-code"
                    style={{
                      color: "#171717",
                      fontSize: "14px",
                      lineHeight: "24px",
                      margin: "8px 0 32px",
                      overflowWrap: "anywhere",
                      textAlign: "center",
                      wordBreak: "break-all",
                    }}
                  >
                    {code}
                  </Text>
                </>
              )}
              <Heading as="h2" style={sectionHeading}>
                Check your balance
              </Heading>
              <Text className="email-paragraph" style={paragraph}>
                In the dashboard, open{" "}
                <Link href={spendingUrl} style={resourceLink}>
                  Spending
                </Link>{" "}
                and look for Credits. You can now use Grok Bot.
              </Text>
              <CreditBalanceExample />
              <Text
                className="email-resources"
                style={{ ...paragraph, fontSize: "14px", marginBottom: "32px" }}
              >
                <Link href="https://x.ai/bot" style={resourceLink}>
                  Download Grok Bot
                </Link>
                {" · "}
                <Link href="https://x.ai/bot/marketplace" style={resourceLink}>
                  Marketplace
                </Link>
                {" · "}
                <Link href="https://x.ai/bot/guides" style={resourceLink}>
                  Guides
                </Link>
              </Text>
              <Text
                className="email-closing"
                style={{ ...paragraph, color: "#171717" }}
              >
                That’s all. Enjoy the event.
              </Text>
              <Text
                className="email-signature"
                style={{ ...paragraph, marginBottom: 0 }}
              >
                See you around,
                <br />
                Grok Bot
              </Text>
            </Section>
          </Container>
        </Section>
      </Body>
    </Html>
  );
}

CreditsEmail.PreviewProps = {
  assetBaseUrl: "http://127.0.0.1:47841",
  code: "PREVIEW-NOT-REDEEMABLE",
  eventName: "Grok Bot Meetup Kuala Lumpur",
  firstName: "Fawwad",
  redeemUrl: "https://example.com/preview-not-redeemable",
} satisfies CreditEmailInput;

export async function renderCreditEmail(input: CreditEmailInput) {
  const html = await render(React.createElement(CreditsEmail, input));
  return {
    html,
    subject: "Your Grok Bot credits are ready",
    text: `${previewText}\n\n${toPlainText(html)}`,
  };
}
