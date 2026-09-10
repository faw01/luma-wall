import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}
const eventId = process.env.LUMA_EVENT_ID;
if (!eventId) {
  throw new Error("Configure LUMA_EVENT_ID in .env.local first.");
}
const tokenFile = resolve(
  process.env.LUMA_OAUTH_FILE ?? "data/luma-oauth.json"
);
const metadata = {
  application_type: "native",
  client_id:
    "https://gist.githubusercontent.com/faw01/01e66ee60aed3d48a0f06415749b344a/raw/client.json",
  client_name: "Luma Wall local connection",
  grant_types: ["authorization_code", "refresh_token"],
  redirect_uris: ["http://127.0.0.1:47822/callback"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
};
let credentials = existsSync(tokenFile)
  ? JSON.parse(readFileSync(tokenFile, "utf8"))
  : {};
if (existsSync(tokenFile)) {
  chmodSync(tokenFile, 0o600);
}
function saveCredentials() {
  mkdirSync(dirname(tokenFile), { mode: 0o700, recursive: true });
  writeFileSync(`${tokenFile}.tmp`, JSON.stringify(credentials), {
    mode: 0o600,
  });
  chmodSync(`${tokenFile}.tmp`, 0o600);
  renameSync(`${tokenFile}.tmp`, tokenFile);
}
let expectedState;
let verifier;
let authorizationUrl;
const provider = {
  clientInformation() {
    return credentials.client;
  },
  clientMetadata: metadata,
  clientMetadataUrl: metadata.client_id,
  codeVerifier() {
    return verifier;
  },
  invalidateCredentials(scope) {
    if (scope === "all") {
      credentials = {};
    } else if (scope === "tokens") {
      credentials.tokens = undefined;
    } else if (scope === "client") {
      credentials.client = undefined;
    } else if (scope === "verifier") {
      verifier = undefined;
    }
    saveCredentials();
  },
  redirectToAuthorization(url) {
    authorizationUrl = url.href;
  },
  redirectUrl: metadata.redirect_uris[0],
  saveClientInformation(value) {
    credentials.client = value;
    saveCredentials();
  },
  saveCodeVerifier(value) {
    verifier = value;
  },
  saveTokens(value) {
    credentials.tokens = value;
    saveCredentials();
  },
  state() {
    expectedState = randomUUID();
    return expectedState;
  },
  tokens() {
    return credentials.tokens;
  },
};
const endpoint = new URL("https://mcp.luma.com");
let client;
let transport;
let server;
async function connect() {
  client = new Client({ name: "luma-wall-local", version: "0.1.0" });
  transport = new StreamableHTTPClientTransport(endpoint, {
    authProvider: provider,
  });
  await client.connect(transport);
}
async function authorize() {
  await new Promise((done, reject) => {
    server = createServer(async (request, response) => {
      const url = new URL(request.url, metadata.redirect_uris[0]);
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("Referrer-Policy", "no-referrer");
      if (url.pathname === "/start" && authorizationUrl) {
        response.writeHead(302, { Location: authorizationUrl });
        response.end();
        return;
      }
      if (url.pathname !== "/callback") {
        response.end("Luma Wall connection");
        return;
      }
      const code = url.searchParams.get("code");
      if (
        !(code && expectedState) ||
        url.searchParams.get("state") !== expectedState
      ) {
        response.writeHead(400);
        response.end(
          "The sign-in could not be verified. Return to the setup tab."
        );
        return;
      }
      expectedState = undefined;
      try {
        await transport.finishAuth(code);
        await client.close();
        await connect();
        response.end(
          "Luma is connected to your local wall. You can close this tab."
        );
        done();
      } catch (error) {
        response.writeHead(502);
        response.end("Connection failed. Return to the terminal.");
        reject(error);
      } finally {
        server.close();
      }
    });
    server.on("error", reject);
    server.listen(47_822, "127.0.0.1", () =>
      console.log(
        "Open http://127.0.0.1:47822/start in your signed-in browser to connect Luma."
      )
    );
  });
}
async function readTool(name, args) {
  if (!["list_guests", "get_event"].includes(name)) {
    throw new Error("This bridge only reads guests and event details.");
  }
  const result = await client.callTool({ arguments: args, name });
  if (result.isError) {
    throw new Error(`Luma ${name} failed. Reconnect or retry later.`);
  }
  const block = result.content?.find((item) => item.type === "text");
  if (!block) {
    throw new Error(`Luma ${name} returned no data.`);
  }
  return JSON.parse(block.text);
}
try {
  try {
    await connect();
  } catch (error) {
    if (!(error instanceof UnauthorizedError && authorizationUrl)) {
      throw error;
    }
    await authorize();
  }
  const event = await readTool("get_event", { event_id: eventId });
  if (event.view !== "manage") {
    throw new Error("This account cannot manage the configured event.");
  }
  console.log(
    `Connected to ${event.event?.name ?? eventId}. Read-only access.`
  );
  console.log(
    "Run npm run luma:publish-connection to update the hosted connection."
  );
} catch (error) {
  console.error(`Luma connection stopped: ${error.message}`);
  process.exitCode = 1;
} finally {
  server?.close();
  await client?.close();
}
