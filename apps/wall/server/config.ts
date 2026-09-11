export const EVENT = {
  host: "Faw Ali",
  lumaUrl: "https://lu.ma/grok-bot",
  name: "Grok Bot Meetup Kuala Lumpur",
  timezone: "Asia/Kuala_Lumpur",
} as const;

export function creditEmailDeliveryEnabled(): boolean {
  return process.env.CREDIT_EMAIL_ENABLED === "true";
}

/** Replace {code} in the redemption link with the guest's assigned code. */
export function creditRedeemUrl(code: string): string | undefined {
  const url = process.env.CREDIT_REDEEM_URL;
  return url ? url.replaceAll("{code}", encodeURIComponent(code)) : undefined;
}
