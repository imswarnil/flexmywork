// CloudFront Function, on viewer request, for /api/mcp only (infra/create-oauth.sh puts it there).
// Claude finds the sign-in from the `WWW-Authenticate` header of a 401. AWS renames that header when it
// leaves a Lambda function URL, and CloudFront runs no function on an error answer, so it cannot be put
// back afterwards. So a request with no token is answered here, before it reaches the function, and so is one
// whose token is not of our kind or says itself that its time is over. That turns away nothing that could have
// worked, and lets in nobody: every other request goes on untouched, and the function checks the token. The words are
// those of `challenge()` in services/app/src/oauth.mjs, the shape that of credential.mjs; a test keeps them in step.
var WHERE = 'resource_metadata="https://app.flexmywork.com/.well-known/oauth-protected-resource/api/mcp", scope="read write"';

function handler(event) {
  var request = event.request;
  var auth = request.headers.authorization;
  var sent = auth ? /^Bearer\s+(\S+)$/i.exec(auth.value) : null;
  var ours = sent ? /^fmw_(at|pk)_[0-9A-Za-z]+_[0-9A-Za-z-]+_([0-9a-z]+)_/.exec(sent[1]) : null;
  if (request.method === 'OPTIONS' || (ours && (ours[2] === '0' || parseInt(ours[2], 36) * 1000 > Date.now()))) return request;
  return {
    statusCode: 401,
    statusDescription: 'Unauthorized',
    headers: {
      'www-authenticate': { value: 'Bearer ' + (sent ? 'error="invalid_token", ' : '') + WHERE },
      'content-type': { value: 'application/json' },
      'cache-control': { value: 'no-store' },
      'x-content-type-options': { value: 'nosniff' }
    },
    body: { encoding: 'text', data: '{"ok":false,"error":"Sign in to Flexmywork to use the connector."}' }
  };
}
