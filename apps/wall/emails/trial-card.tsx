// biome-ignore lint/correctness/noUnusedImports: The standalone email renderer uses the classic JSX transform.
import React from "react";
import { Column, Heading, Row, Section, Text } from "react-email";
import { emailCornerRadius } from "./theme";

const features = [
  "Access to all features",
  "Limited usage",
  "Does not charge your card unless you subscribe",
];

export function TrialCard() {
  return (
    <Section
      className="trial-card"
      data-skip-in-text="true"
      style={{
        backgroundColor: "#f5f5f3",
        border: "1px solid #ddddda",
        borderRadius: emailCornerRadius,
        margin: "0 auto 32px",
        maxWidth: "260px",
        width: "100%",
      }}
    >
      <Row>
        <Column style={{ padding: "18px" }}>
          <Heading
            as="h3"
            className="trial-title"
            style={{
              color: "#171717",
              fontSize: "18px",
              fontWeight: 400,
              lineHeight: "24px",
              margin: "0 0 32px",
            }}
          >
            Start a Trial
          </Heading>
          <Text
            className="trial-price"
            style={{
              color: "#171717",
              fontSize: "26px",
              lineHeight: "32px",
              margin: "0 0 12px",
            }}
          >
            Free{" "}
            <span
              className="trial-muted"
              style={{ color: "#5f5f5f", fontSize: "13px" }}
            >
              (credit card required)
            </span>
          </Text>
          <Section>
            {features.map((feature) => (
              <Row key={feature}>
                <Column
                  className="trial-muted"
                  style={{
                    color: "#5f5f5f",
                    fontSize: "14px",
                    lineHeight: "20px",
                    paddingBottom: "8px",
                    verticalAlign: "top",
                    width: "20px",
                  }}
                >
                  ✓
                </Column>
                <Column style={{ paddingBottom: "8px", verticalAlign: "top" }}>
                  <Text
                    className="trial-muted"
                    style={{
                      color: "#5f5f5f",
                      fontSize: "14px",
                      lineHeight: "20px",
                      margin: 0,
                    }}
                  >
                    {feature}
                  </Text>
                </Column>
              </Row>
            ))}
          </Section>
          <Section style={{ marginTop: "56px" }}>
            <Text
              className="trial-action"
              style={{
                border: "1px solid #c9c9c6",
                borderRadius: emailCornerRadius,
                color: "#171717",
                display: "block",
                fontSize: "16px",
                fontWeight: 400,
                lineHeight: "20px",
                margin: 0,
                padding: "6px 0",
                textAlign: "center",
                textDecoration: "none",
              }}
            >
              Activate Trial
            </Text>
          </Section>
        </Column>
      </Row>
    </Section>
  );
}
