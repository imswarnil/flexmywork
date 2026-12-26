// Our sign-in for other tools, in facts: the addresses, what we say about ourselves, and the 401 that points
// here. We are a small OAuth 2.1 server for one resource, ourselves (docs/connector.md, "How sign-in works").
//
//   credential.mjs  the strings we give out          authorize.mjs   the pages a signed-in person sees
//   clients.mjs     who is asking to be let in       oauth-api.mjs   register, token and revoke, for the tool
//   grants.mjs      the rows, and who a token is     bearer.mjs      the header of a call
const ORIGIN = (process.env.APP_ORIGIN || "https://app.flexmywork.com").replace(/\/+$/, "");
export const ISSUER = ORIGIN;
/** The connector's address, exactly as a person pastes it. */
export const RESOURCE = `${ORIGIN}/api/mcp`;
export const METADATA = `${ORIGIN}/.well-known/oauth-protected-resource/api/mcp`;
export const SCOPES = Object.freeze(["read", "write"]);

/** The names a token may be asked for (RFC 8707): the connector, or our API. One token opens both. */
const OURS = [RESOURCE, `${ORIGIN}/api`, `${ORIGIN}/api/v1`];
export const isOurs = (resource) => typeof resource === "string" && OURS.includes(resource.replace(/\/$/, ""));

/** OAuth protected resource metadata (RFC 9728). */
export const resourceMetadata = () => ({ resource: RESOURCE, authorization_servers: [ISSUER], bearer_methods_supported: ["header"], scopes_supported: SCOPES, resource_name: "Flexmywork" });

/** OAuth authorization server metadata (RFC 8414). `/authorize` is a page of the app: the person signs in there as always. */
export const serverMetadata = () => {
  const methods = ["none", "client_secret_basic", "client_secret_post"];
  return {
    issuer: ISSUER, authorization_endpoint: `${ORIGIN}/authorize`, token_endpoint: `${ORIGIN}/api/oauth/token`, registration_endpoint: `${ORIGIN}/api/oauth/register`, revocation_endpoint: `${ORIGIN}/api/oauth/revoke`,
    scopes_supported: SCOPES, response_types_supported: ["code"], response_modes_supported: ["query"], grant_types_supported: ["authorization_code", "refresh_token", "client_credentials"], code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: methods, revocation_endpoint_auth_methods_supported: methods, client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
  };
};

/**
 * What a 401 says, so that a client knows where to sign in. AWS renames this header when it leaves the
 * function, so a request with no token, or one that is plainly over, is answered at CloudFront
 * (infra/cf-connector-viewer.js) with these same words. A test keeps the two in step.
 */
export const challenge = (bad = false) => `Bearer ${bad ? 'error="invalid_token", ' : ""}resource_metadata="${METADATA}", scope="${SCOPES.join(" ")}"`;
