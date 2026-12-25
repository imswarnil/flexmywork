// CloudFront Function (viewer request) for /api/*.
// Writes the visitor's network address, as CloudFront itself saw it, into one header. Whatever a
// visitor put in that header is replaced, so the API can trust it. Used to count one vote per visitor.
function handler(event) {
  var request = event.request;
  request.headers['x-fmw-ip'] = { value: event.viewer.ip };
  return request;
}
