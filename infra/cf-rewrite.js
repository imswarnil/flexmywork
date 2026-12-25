// CloudFront Function (viewer request) for the static site.
// 1. One address for the site: www.flexmywork.com -> flexmywork.com (permanent).
// 2. S3 behind CloudFront does not resolve folders, so /unsubscribe or /unsubscribe/ would be a 404.
// 3. A person's public page, /p/<handle>, is one page for every handle: /p/index.html. Its own files
//    (/p/p.css, /p/p.js) have a dot in the name and load as they are.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers.host ? request.headers.host.value : '';

  if (host === 'www.flexmywork.com') {
    var qs = [];
    for (var k in request.querystring) {
      var v = request.querystring[k];
      qs.push(v.multiValue ? v.multiValue.map(function (m) { return k + '=' + m.value; }).join('&') : k + '=' + v.value);
    }
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: 'https://flexmywork.com' + uri + (qs.length ? '?' + qs.join('&') : '') } },
    };
  }

  if (uri.startsWith('/api/')) return request;
  if (uri === '/unsubscribe.html') {
    request.uri = '/unsubscribe/index.html'; // links in emails sent from the first landing page
  } else if (uri.startsWith('/p/') && uri.indexOf('.', 3) === -1) {
    request.uri = '/p/index.html';
  } else if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (uri.lastIndexOf('.') < uri.lastIndexOf('/')) {
    request.uri = uri + '/index.html';
  }
  return request;
}
