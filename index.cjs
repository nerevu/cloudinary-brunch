// Cloudinary Uploader

const cloudinary = require("cloudinary").v2;
const loggy = require("loggy");
const plur = require("plur");
const prettyBytes = require("pretty-bytes");

// Set default Cloudinary configuration
const cloudinaryPattern = /\.(gif|jpg|jpe|jpeg|png|webp|bmp|ps|ept|eps|pdf|psd|arw|cr2|svg|tif|tiff|webp)$/;
const cloudinaryUseFilename = true;
const cloudinaryUniqueFilename = false;
const cloudinaryOverwrite = true;

exports = module.exports = class {
  constructor(config) {
    this.config = config.plugins.cloudinary || {};
    const cloudinaryURL = process.env.CLOUDINARY_URL;

    if (this.config.auth) {
      const auth = {
        cloud_name: this.config.auth.cloudName,
        api_key: this.config.auth.apiKey,
        api_secret: this.config.auth.apiSecret
      };

      cloudinary.config(auth);
      loggy.info(`[cloudinary] configured for cloud ${auth.cloud_name}`);
    } else if (cloudinaryURL) {
      const cloudName = cloudinaryURL.split("@").slice(-1)[0];
      loggy.info(`[cloudinary] configured for cloud ${cloudName}`);
    } else {
      loggy.warn(
        "[cloudinary] no configuration found! Try setting CLOUDINARY_URL env."
      );
    }

    this.config = Object.assign(
      {
        pattern: cloudinaryPattern,
        useFilename: cloudinaryUseFilename,
        uniqueFilename: cloudinaryUniqueFilename,
        overwrite: cloudinaryOverwrite,
        invalidate: cloudinaryOverwrite,
        transforms: []
      },
      this.config
    );

    this.config.pattern = new RegExp(this.config.pattern);
  }

  onCompile(files, assets) {
    const startTime = Date.now();
    const promises = [];
    let oldBytes = 0;
    let newBytes = 0;

    for (const asset of assets) {
      if (!this.config.pattern.test(asset.destinationPath)) {
        continue;
      }

      promises.push(
        new Promise((resolve, reject) => {
          const data = Buffer.from(asset.compiled);
          oldBytes += data.length;

          cloudinary.uploader.upload(
            asset.path,
            {
              resource_type: "image",
              folder: this.config.folder,
              use_filename: this.config.useFilename,
              unique_filename: this.config.uniqueFilename,
              overwrite: this.config.overwrite
            },
            function(error, result) {
              if (error) return reject(error);
              newBytes += result.bytes;
              resolve(result);
            }
          );
        })
      );
    }

    // A failed upload used to crash the build (result is undefined on error).
    // Report every failure instead, and fail the build once all uploads settle.
    return Promise.allSettled(promises).then(results => {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      const failed = results.filter(result => result.status === "rejected");
      const uploaded = results.length - failed.length;
      const saved = prettyBytes(oldBytes - newBytes);

      loggy.info(
        `[cloudinary] uploaded ${uploaded} ${plur(
          "image",
          uploaded
        )} and saved ${saved} in ${elapsed} sec`
      );

      if (failed.length) {
        const reasons = [
          ...new Set(
            failed.map(
              ({ reason }) => (reason && reason.message) || String(reason)
            )
          )
        ];
        loggy.error(
          `[cloudinary] ${failed.length} ${plur(
            "upload",
            failed.length
          )} failed: ${reasons.join("; ")}`
        );
        process.exitCode = 1;
      }
    });
  }

  optimize() {}
};

exports.prototype.brunchPlugin = true;
