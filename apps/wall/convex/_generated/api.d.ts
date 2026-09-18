/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as board from "../board.js";
import type * as checkins from "../checkins.js";
import type * as credits from "../credits.js";
import type * as crons from "../crons.js";
import type * as grants from "../grants.js";
import type * as http from "../http.js";
import type * as lib_event from "../lib/event.js";
import type * as lib_guests from "../lib/guests.js";
import type * as lib_signature from "../lib/signature.js";
import type * as luma from "../luma.js";
import type * as mail from "../mail.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  board: typeof board;
  checkins: typeof checkins;
  credits: typeof credits;
  crons: typeof crons;
  grants: typeof grants;
  http: typeof http;
  "lib/event": typeof lib_event;
  "lib/guests": typeof lib_guests;
  "lib/signature": typeof lib_signature;
  luma: typeof luma;
  mail: typeof mail;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
