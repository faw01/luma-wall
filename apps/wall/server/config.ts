import { DEFAULT_CAPACITY } from "@repo/checkin/board";

export const EVENT = {
  host: "Faw Ali",
  lumaUrl: "https://lu.ma/grok-bot",
  name: "Grok Bot Meetup Kuala Lumpur",
  timezone: "Asia/Kuala_Lumpur",
} as const;

export function eventCapacity(): number {
  const raw = process.env.EVENT_CAPACITY;
  if (!raw) {
    return DEFAULT_CAPACITY;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CAPACITY;
}

export function lumaEventId(): string | undefined {
  const id = process.env.LUMA_EVENT_ID;
  return id && id.length > 0 ? id : undefined;
}

export function creditEmailDeliveryEnabled(): boolean {
  return process.env.CREDIT_EMAIL_ENABLED === "true";
}

/** Replace {code} in the redemption link with the guest's assigned code. */
export function creditRedeemUrl(code: string): string | undefined {
  const url = process.env.CREDIT_REDEEM_URL;
  return url ? url.replaceAll("{code}", encodeURIComponent(code)) : undefined;
}
