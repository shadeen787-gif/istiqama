// Production static file server for the built Istiqamah React app.
// Zero extra dependencies on purpose. Serves the Vite build output in dist/,
// falling back to index.html for any unknown path so client-side routes
// (react-router-dom, e.g. /login, /admin/users) work on direct load/refresh.
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const DIST = path.join(__dirname, "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};

function sendFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) return sendIndexFallback(res);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(data);
  });
}

function sendIndexFallback(res) {
  fs.readFile(path.join(DIST, "index.html"), (err, data) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Build not found — did `npm run build` run before start?");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const filePath = path.normalize(path.join(DIST, urlPath));

  if (!filePath.startsWith(DIST)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }

  if (urlPath === "/" || path.extname(filePath) === "") {
    // no extension -> either the SPA root or a client-side route: try the
    // real file first, else fall back to index.html.
    fs.stat(filePath, (err, stat) => {
      if (!err && stat.isFile()) return sendFile(res, filePath);
      return sendIndexFallback(res);
    });
    return;
  }

  sendFile(res, filePath);
});

server.listen(PORT, () => {
  console.log(`Istiqamah app listening on port ${PORT}`);
});
