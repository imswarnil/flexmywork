// CloudFront Function (viewer request) for the static site.
// 1. One address for the site: flexmywork.com -> www.flexmywork.com (permanent).
// 2. S3 behind CloudFront does not resolve folders, so /unsubscribe or /unsubscribe/ would be a 404.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers.host ? request.headers.host.value : '';

  if (host === 'flexmywork.com') {
    var qs = [];
    for (var k in request.querystring) {
      var v = request.querystring[k];
      qs.push(v.multiValue ? v.multiValue.map(function (m) { return k + '=' + m.value; }).join('&') : k + '=' + v.value);
    }
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: 'https://www.flexmywork.com' + uri + (qs.length ? '?' + qs.join('&') : '') } },
    };
  }

  if (uri.startsWith('/api/')) return request;
  if (uri === '/unsubscribe.html') {
    request.uri = '/unsubscribe/index.html'; // links in emails sent from the first landing page
  } else if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (uri.lastIndexOf('.') < uri.lastIndexOf('/')) {
    request.uri = uri + '/index.html';
  }
  return request;
}
