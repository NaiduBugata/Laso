const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const shortRoot = process.env.LASO_SUBST_DRIVE || 'W:';
const rootTarget =
  process.env.LASO_REAL_ROOT ||
  'C:\\Users\\HP\\OneDrive\\画像\\ドキュメント\\Internship\\Laso\\admin-mobile';

function remap(p) {
  if (typeof p === 'string' && p.toLowerCase().startsWith(rootTarget.toLowerCase())) {
    return shortRoot + p.slice(rootTarget.length);
  }
  return p;
}

const origNative = fs.realpathSync.native.bind(fs.realpathSync);
const origSync = fs.realpathSync.bind(fs);
const origCb = fs.realpath.bind(fs);
const origProm = fsp.realpath.bind(fsp);

fs.realpathSync = function (p, opts) { return remap(origSync(p, opts)); };
fs.realpathSync.native = function (p, opts) { return remap(origNative(p, opts)); };
fs.realpath = function (p, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = undefined; }
  origCb(p, opts, (err, res) => cb(err, remap(res)));
};
fs.realpath.native = function (p, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = undefined; }
  origCb.native(p, opts, (err, res) => cb(err, remap(res)));
};
fsp.realpath = async function (p, opts) { return remap(await origProm(p, opts)); };
fs.promises.realpath = fsp.realpath;
