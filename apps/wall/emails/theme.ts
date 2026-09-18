export const emailCornerRadius = "8px";

export const emailDarkStyles = `
  @media (prefers-color-scheme: dark) {
    .email-body { background-color: #161616 !important; }
    .email-main { background-color: #000000 !important; }
    .email-main h1, .email-main h2, .email-greeting, .email-closing,
    .email-signature, .email-resources a { color: #f4f4ef !important; }
    .email-paragraph { color: #b8b8b3 !important; }
    .email-code { color: #f4f4ef !important; }
    .email-paragraph a { color: #f4f4ef !important; }
    .email-divider { border-top-color: #30302d !important; }
    .email-redeem { background-color: #f4f4ef !important; color: #101010 !important; }
    .trial-card { background-color: #191919 !important; border-color: #303030 !important; }
    .trial-title, .trial-price, .trial-action { color: #f4f4ef !important; }
    .trial-muted { color: #a0a0a0 !important; }
    .trial-action { border-color: #424242 !important; }
    .credit-balance-card {
      background-color: #181818 !important;
      background-image: radial-gradient(circle at 1px 1px, #272727 1px, #181818 1.6px) !important;
      border-color: #282828 !important;
    }
    .credit-title, .credit-amount { color: #f0f0f0 !important; }
    .credit-description { color: #b8b8b8 !important; }
    .credit-remaining { color: #9a9a9a !important; }
  }
`;
