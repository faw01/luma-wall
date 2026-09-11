// biome-ignore lint/correctness/noUnusedImports: The standalone email renderer uses the classic JSX transform.
import React from "react";
import { Column, Heading, Row, Section, Text } from "react-email";
import { emailCornerRadius } from "./theme";

const creditTypography = {
  fontFamily:
    'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  fontWeight: 400,
  letterSpacing: "normal",
};

export function CreditBalanceExample() {
  return (
    <Section data-skip-in-text="true" style={{ margin: "0 0 24px" }}>
      <Section
        className="credit-balance-card"
        style={{
          backgroundColor: "#f5f5f3",
          backgroundImage:
            "radial-gradient(circle at 1px 1px, #ddddda 1px, #f5f5f3 1.6px)",
          backgroundPosition: "5px 5px",
          backgroundSize: "10px 10px",
          border: "1px solid #ddddda",
          borderRadius: emailCornerRadius,
          width: "100%",
        }}
      >
        <Row>
          <Column style={{ padding: "20px 16px 20px 20px" }}>
            <Heading
              as="h3"
              className="credit-title"
              style={{
                ...creditTypography,
                color: "#171717",
                fontSize: "16px",
                lineHeight: "24px",
                margin: 0,
              }}
            >
              Credits
            </Heading>
            <Text
              className="credit-description"
              style={{
                ...creditTypography,
                color: "#505050",
                fontSize: "13px",
                lineHeight: "20px",
                margin: 0,
              }}
            >
              Your account has a credit balance that will be automatically
              applied to your next invoice.
            </Text>
          </Column>
          <Column
            style={{
              padding: "20px 20px 20px 0",
              textAlign: "right",
              verticalAlign: "middle",
              width: "96px",
            }}
          >
            <Text
              className="credit-amount"
              style={{
                ...creditTypography,
                color: "#171717",
                fontSize: "20px",
                fontVariantNumeric: "tabular-nums",
                lineHeight: "28px",
                margin: "0 0 4px",
                whiteSpace: "nowrap",
              }}
            >
              $30.00
            </Text>
            <Text
              className="credit-remaining"
              style={{
                ...creditTypography,
                color: "#616161",
                fontSize: "12px",
                lineHeight: "16px",
                margin: 0,
              }}
            >
              remaining
            </Text>
          </Column>
        </Row>
      </Section>
    </Section>
  );
}
