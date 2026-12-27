// CloudFront Function (viewer request) for the static sites: flexmywork.com, staging, app and admin.
// 1. One address for the site: www.flexmywork.com -> flexmywork.com (permanent).
// 2. S3 behind CloudFront does not resolve folders, so /unsubscribe or /unsubscribe/ would be a 404.
// 3. A person's public page is flexmywork.com/<handle>: one page, /p/index.html, for every handle. An address of one
//    word is a handle when it could be one and is not in NAMES. The site's own names always win.
// 4. The older address of that page, /p/<handle>, goes to the new one. What is after the # goes along by itself.
// NAMES is empty here on purpose: infra/build-rewrite.mjs fills it in from the one list, services/app/src/names.mjs.
// While it is empty no address is a handle. Do not publish this file by hand: infra/publish-rewrite.sh does it.
var NAMES = [];

/** The same rule as HANDLE in services/app/src/scope.mjs: 3 to 30 of a-z, 0-9 and single dashes, a letter or number at each end. */
function isHandle(word) {
  return word.length >= 3 && word.length <= 30 && /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(word) && word.indexOf('--') === -1;
}
function goTo(address, code, says) {
  return { statusCode: code, statusDescription: says, headers: { location: { value: address } } };
}

function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers.host ? request.headers.host.value : '';
  var site = host === 'flexmywork.com' || host === 'staging.flexmywork.com';

  if (host === 'www.flexmywork.com') {
    var qs = [];
    for (var k in request.querystring) {
      var v = request.querystring[k];
      qs.push(v.multiValue ? v.multiValue.map(function (m) { return k + '=' + m.value; }).join('&') : k + '=' + v.value);
    }
    return goTo('https://flexmywork.com' + uri + (qs.length ? '?' + qs.join('&') : ''), 301, 'Moved Permanently');
  }

  // The leaderboard was at /projects for a few days.
  if (site && (uri === '/projects' || uri === '/projects/')) return goTo('https://' + host + '/leaderboard', 301, 'Moved Permanently');
  if (site && uri === '/sitemap.xml') return goTo('https://' + host + '/sitemap-index.xml', 301, 'Moved Permanently');   // where many crawlers look first

  if (uri.startsWith('/api/')) return request;
  var parts = uri.toLowerCase().split('/').filter(function (part) { return part !== ''; });
  var taken = NAMES.length === 0;

  // Not permanent (302), so a browser never keeps it for good.
  if (parts[0] === 'p' && parts.length > 1 && parts.length < 4 && isHandle(parts[1]) && parts[1] !== 'media' && uri.indexOf('.') === -1 && !taken && (site || host === 'app.flexmywork.com')) {
    return goTo('https://' + (site ? host : 'flexmywork.com') + '/' + parts[1] + (parts.length === 3 && /^[a-z0-9-]+$/.test(parts[2]) ? '#project-' + parts[2] : ''), 302, 'Found');
  }
  if (site && !taken && parts.length === 1 && isHandle(parts[0]) && NAMES.indexOf(parts[0]) === -1) {
    request.uri = '/p/index.html';
    return request;
  }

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
