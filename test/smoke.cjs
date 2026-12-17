// Smoke test: load the plugin the way brunch does, then upload through a
// stubbed Cloudinary uploader where some uploads fail.
const assert = require("assert/strict");
const cloudinary = require("cloudinary").v2;

// The failed uploads below log errors, and loggy turns errors into desktop
// notifications by spawning notify-send, which CI runners don't have.
require("loggy").notifications = false;

let calls = 0;
cloudinary.uploader.upload = (path, options, callback) => {
  const ok = calls++ % 3 === 0;
  setTimeout(() =>
    ok
      ? callback(undefined, { bytes: 5 })
      : callback({ message: "Request Timeout", http_code: 499 })
  );
};

// Brunch require()s the package and only uses it when the result is a class
// with prototype.brunchPlugin set (brunch/lib/utils/plugins.js).
const Plugin = require("..");
assert.equal(typeof Plugin, "function", "require() returns the plugin class");
assert.equal(Plugin.prototype.brunchPlugin, true, "brunch recognizes it");

// Every configuration path constructs without throwing.
delete process.env.CLOUDINARY_URL;
new Plugin({ plugins: {} });
const auth = { cloudName: "demo", apiKey: "key", apiSecret: "secret" };
new Plugin({ plugins: { cloudinary: { auth } } });
process.env.CLOUDINARY_URL = "cloudinary://key:secret@demo";
const plugin = new Plugin({ plugins: {} });

const assets = ["a.png", "b.jpg", "c.gif", "d.txt"].map(name => ({
  path: `app/assets/${name}`,
  destinationPath: `public/${name}`,
  compiled: Buffer.alloc(10)
}));

plugin.onCompile([], assets).then(() => {
  assert.equal(calls, 3, "only images are uploaded");
  assert.equal(process.exitCode, 1, "failed uploads fail the build");
  process.exitCode = 0;
  console.log("smoke: ok");
});
