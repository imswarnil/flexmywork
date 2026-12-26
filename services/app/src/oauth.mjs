// Where a client signs in to the Claude connector, and which clients it may be. Facts only: the user pool
// does the signing in (docs/connector.md, "How sign-in works").
//
// The pool itself now knows Claude: infra/connector-easy.sh gives it a policy that lets in the two client
// documents below and nothing else (client id metadata documents). So we run no authorization server and
// no registration endpoint of our own, tokens keep their true issuer, and the addresses Claude sends
// people back to are the ones Anthropic publishes in those documents.
import { ISSUER } from "../../api/src/token.mjs";

const ORIGIN = (process.env.APP_ORIGIN || "https://app.flexmywork.com").replace(/\/+$/, "");
/** The connector's address, exactly as a person pastes it. Tokens are asked for in this name (RFC 8707). */
export const RESOURCE = `${ORIGIN}/api/mcp`;
export const METADATA = `${ORIGIN}/.well-known/oauth-protected-resource/api/mcp`;
const SCOPE = "openid";

/** Claude's own client ids: the addresses of the documents that describe it. Claude (web, desktop, phone), then Claude Code. */
export const CLAUDE_CLIENTS = Object.freeze(["https://claude.ai/oauth/mcp-oauth-client-metadata", "https://claude.ai/oauth/claude-code-client-metadata"]);

/** OAuth protected resource metadata (RFC 9728): the user pool signs people in for this server. */
export const resourceMetadata = () => ({ resource: RESOURCE, authorization_servers: [ISSUER], bearer_methods_supported: ["header"], scopes_supported: [SCOPE], resource_name: "Flexmywork" });

/**
 * What a 401 says, so that a client knows where to sign in. AWS renames this header when it leaves the
 * function, so a request with no token at all is answered at CloudFront (infra/cf-connector-viewer.js),
 * with these same words. A test keeps the two in step.
 */
export const challenge = (bad = false) => `Bearer ${bad ? 'error="invalid_token", ' : ""}resource_metadata="${METADATA}", scope="${SCOPE}"`;
