import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const viewsDir = path.resolve(__dirname, "..", "views");
const publicDir = path.resolve(__dirname, "..", "public");
const studioAssetsDir = path.resolve(__dirname, "..", "..", "public", "assets", "aistudio");
const flagsDir = path.resolve(__dirname, "..", "..", "node_modules", "flag-icons", "flags", "4x3");

const LONG_CACHE_RE = /\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|mp3|wav|ogg)$/i;
const ASSET_CACHE_RE = /\.(?:css|js|mjs)$/i;

function applyStaticCacheHeaders(res, filePath) {
  if (LONG_CACHE_RE.test(filePath)) {
    res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
  } else if (ASSET_CACHE_RE.test(filePath)) {
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
  }
}

const configViewEngine = (app) => {
  app.use("/assets/aistudio", express.static(studioAssetsDir, { etag: true, lastModified: true, setHeaders: applyStaticCacheHeaders }));
  app.use("/flags", express.static(flagsDir, { maxAge: "7d", immutable: true, etag: true }));
  app.use(express.static(publicDir, { etag: true, lastModified: true, setHeaders: applyStaticCacheHeaders }));
  app.set("view engine", "ejs");
  app.set("views", viewsDir);
};

export default configViewEngine;
