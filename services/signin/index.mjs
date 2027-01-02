// The user pool asks this function before it makes an account. Two things are decided here:
//
//   Who may join. JOIN is `closed` (only people who were invited from the console have an account) or `open`.
//   One person, one account. Somebody who was invited by email and then presses "Continue with Google" would get a second, empty account.
//   Here Google is joined to the account they have instead.
//
// What it throws is a word the app knows (apps/app/src/lib/session.tsx and cognito.ts): the pool hands it back after "error".
//   FMW_LINKED      Google was joined to their account just now; the app goes to Google once more, and is in
//   FMW_NOT_YET     accounts are not open, and this address has none
//   FMW_USE_GOOGLE  this address has an account that was made with Google
// Nothing about a person is logged. The SDK comes with the Lambda runtime, so there is nothing to install or to pack.
const lower = (s) => String(s ?? "").trim().toLowerCase();
const EMAIL = /^[^\s"\\*@]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/;   // no quote or backslash: it goes into a filter
const attr = (u, name) => u.Attributes?.find((a) => a.Name === name)?.Value;

/** `sdk`: { find(pool, email), link(pool, username, googleId) }. Tests give their own. */
export const makeCheck = ({ sdk, join = () => process.env.JOIN }) => async (event) => {
  const from = event.triggerSource, pool = event.userPoolId, given = event.request?.userAttributes ?? {}, email = lower(given.email);
  if (from === "PreSignUp_AdminCreateUser") return event;   // the console invites: that is the decision
  if (!EMAIL.test(email)) throw new Error("FMW_NOT_YET");
  const found = (await sdk.find(pool, email)).filter((u) => u.Enabled !== false && lower(attr(u, "email")) === email);

  if (from === "PreSignUp_ExternalProvider") {
    const [provider, ...rest] = String(event.userName).split("_"), id = rest.join("_");
    if (lower(provider) !== "google" || !id || String(given.email_verified) !== "true") throw new Error("FMW_NOT_YET");
    // Only an account whose address was proven, by the code we sent or by the invitation. Otherwise somebody could make an account with
    // another person's address and a password they know, and wait for that person to come in with Google.
    const own = found.find((u) => u.UserStatus !== "EXTERNAL_PROVIDER" && u.UserStatus !== "UNCONFIRMED" && attr(u, "email_verified") === "true");
    if (own) { await sdk.link(pool, own.Username, id); throw new Error("FMW_LINKED"); }
  } else if (found.some((u) => u.UserStatus === "EXTERNAL_PROVIDER")) throw new Error("FMW_USE_GOOGLE");

  if (join() !== "open") throw new Error("FMW_NOT_YET");
  return event;
};

let sdk = null;
async function real() {
  const { CognitoIdentityProviderClient, ListUsersCommand, AdminLinkProviderForUserCommand } = await import("@aws-sdk/client-cognito-identity-provider");
  const client = new CognitoIdentityProviderClient({});
  return {
    find: async (UserPoolId, email) => (await client.send(new ListUsersCommand({ UserPoolId, Filter: `email = "${email}"`, Limit: 10 }))).Users ?? [],
    link: (UserPoolId, username, id) => client.send(new AdminLinkProviderForUserCommand({ UserPoolId, DestinationUser: { ProviderName: "Cognito", ProviderAttributeValue: username }, SourceUser: { ProviderName: "Google", ProviderAttributeName: "Cognito_Subject", ProviderAttributeValue: id } })),
  };
}
export const handler = async (event) => makeCheck({ sdk: (sdk ??= await real()) })(event);
