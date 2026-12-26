// CloudFront Function, on viewer request, for /api/mcp only (infra/connector-easy.sh puts it there).
// Claude finds the sign-in from the `WWW-Authenticate` header of a 401. AWS renames that header when it
// leaves a Lambda function URL, and CloudFront runs no function on an error answer, so it cannot be put
// back afterwards. So a request with no token is answered here, before it reaches the function. Every
// request with a token goes on untouched, and the function checks it. The words are those of `challenge()`
// in services/app/src/oauth.mjs; a test keeps the two in step.
var SAYS = 'Bearer resource_metadata="https://app.flexmywork.com/.well-known/oauth-protected-resource/api/mcp", scope="openid"';

function handler(event) {
  var request = event.request;
  var auth = request.headers.authorization;
  if (request.method === 'OPTIONS' || (auth && /^Bearer\s+\S/i.test(auth.value))) return request;
  return {
    statusCode: 401,
    statusDescription: 'Unauthorized',
    headers: {
      'www-authenticate': { value: SAYS },
      'content-type': { value: 'application/json' },
      'cache-control': { value: 'no-store' },
      'x-content-type-options': { value: 'nosniff' }
    },
    body: { encoding: 'text', data: '{"ok":false,"error":"Sign in to Flexmywork to use the connector."}' }
  };
}
