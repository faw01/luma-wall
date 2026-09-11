import {
  OAuthClientInformationSchema,
  OAuthTokensSchema,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { z } from "zod";

/** The OAuth client Luma issued to this wall and the tokens it is currently holding. */
export const lumaConnectionSchema = z.object({
  client: OAuthClientInformationSchema,
  tokens: OAuthTokensSchema,
});
export type LumaConnection = z.infer<typeof lumaConnectionSchema>;
export type LumaTokens = LumaConnection["tokens"];

/** Registered once with Luma's MCP service; the connect script and the reader share it. */
export const lumaClientMetadata = {
  client_id:
    "https://gist.githubusercontent.com/faw01/01e66ee60aed3d48a0f06415749b344a/raw/client.json",
  client_name: "Luma Wall local connection",
  grant_types: ["authorization_code", "refresh_token"],
  redirect_uris: ["http://127.0.0.1:47822/callback"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
};
