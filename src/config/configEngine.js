import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const viewsDir = path.resolve(__dirname, "..", "views");
const publicDir = path.resolve(__dirname, "..", "public");
const studioAssetsDir = path.resolve(__dirname, "..", "..", "public", "assets", "aistudio");
const flagsDir = path.resolve(__dirname, "..", "..", "node_modules", "flag-icons", "flags", "4x3");

const configViewEngine = (app) => {
  app.use("/assets/aistudio", express.static(studioAssetsDir));
  app.use("/flags", express.static(flagsDir, { maxAge: "7d" }));
  app.use(express.static(publicDir));
  app.set("view engine", "ejs");
  app.set("views", viewsDir);
};

export default configViewEngine;
