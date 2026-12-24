// CloudFront Function (viewer request) for the static site.
// S3 behind CloudFront does not resolve folders, so /unsubscribe or /unsubscribe/ would be a 404.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (uri.lastIndexOf('.') < uri.lastIndexOf('/')) {
    request.uri = uri + '/index.html';
  }
  return request;
}
