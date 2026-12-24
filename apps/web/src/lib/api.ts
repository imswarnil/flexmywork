// POST JSON to our API. The API is a Lambda Function URL behind CloudFront, and AWS only
// accepts a request body there when the request carries the SHA-256 of that body.
export async function postJson(url: string, data: unknown): Promise<Response> {
  const body = JSON.stringify(data);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-amz-content-sha256': hash }, body });
}
