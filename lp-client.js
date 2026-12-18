var http = require('http');
var https = require('https');

var target;
var debug = false;

var escape = function (s) {
  return '"' + String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ') + '"';
};

var post = function (body, retries) {
  var req = (target.protocol === 'https:' ? https : http).request({
    method: 'POST',
    hostname: target.hostname,
    port: target.port,
    path: target.pathname + target.search,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': Buffer.byteLength(body) },
    timeout: 5000
  }, function (res) {
    res.resume();
    if (res.statusCode >= 500 && retries > 0) return setTimeout(function () { post(body, retries - 1); }, 1000);
    if (res.statusCode >= 300) console.log('LP write failed: HTTP ' + res.statusCode);
    else if (debug) console.log('LP write OK');
  });
  req.on('timeout', function () { req.destroy(new Error('timeout')); });
  req.on('error', function (err) {
    if (retries > 0) return setTimeout(function () { post(body, retries - 1); }, 1000);
    console.log('LP write failed: ' + err.message);
  });
  req.end(body);
};

module.exports = {
  init: function (lpUrl, dbg) {
    target = new URL(lpUrl);
    target.searchParams.set('precision', 'ns');
    debug = dbg;
  },
  escape: escape,
  write: function (lines) {
    if (target && lines.length) post(lines.join('\n') + '\n', 2);
  }
};
