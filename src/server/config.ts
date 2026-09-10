import { readFileSync } from "node:fs";
import { DEFAULT_CAPACITY } from "@/domain/types";

export const EVENT = {
  name: "Grok Bot Meetup Kuala Lumpur",
  host: "Faw Ali",
  lumaUrl: "https://lu.ma/grok-bot",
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

function splitCodes(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((code) => code.trim())
    .filter((code) => code.length > 0 && !/^code$/i.test(code));
}

export function creditCodesFromEnv(): string[] {
  const fromEnv = process.env.CREDIT_CODES
    ? splitCodes(process.env.CREDIT_CODES)
    : [];
  if (fromEnv.length > 0) {
    return fromEnv;
  }
  try {
    return splitCodes(readFileSync("data/codes.csv", "utf8"));
  } catch {
    return [];
  }
}

export function boardDataFile(): string {
  return process.env.BOARD_DATA_FILE ?? "data/board.json";
}

export function lumaWebhookSecret(): string | undefined {
  const secret = process.env.LUMA_WEBHOOK_SECRET;
  return secret && secret.length > 0 ? secret : undefined;
}

export function lumaApiKey(): string | undefined {
  const key = process.env.LUMA_API_KEY;
  return key && key.length > 0 ? key : undefined;
}

export function lumaEventId(): string | undefined {
  const id = process.env.LUMA_EVENT_ID;
  return id && id.length > 0 ? id : undefined;
}

/** Resend API key. Unset means credit emails are recorded as skipped. */
export function resendApiKey(): string | undefined {
  const key = process.env.RESEND_API_KEY;
  return key && key.length > 0 ? key : undefined;
}

/** Sender address for credit emails, plain or with a display name. */
export function creditEmailFrom(): string | undefined {
  const from = process.env.CREDIT_EMAIL_FROM;
  return from && from.length > 0 ? from : undefined;
}

export function creditEmailDeliveryEnabled(): boolean {
  return process.env.CREDIT_EMAIL_ENABLED === "true";
}

/** Replace {code} in the redemption link with the guest's assigned code. */
export function creditRedeemUrl(code: string): string | undefined {
  const url = process.env.CREDIT_REDEEM_URL;
  return url ? url.replaceAll("{code}", encodeURIComponent(code)) : undefined;
}
