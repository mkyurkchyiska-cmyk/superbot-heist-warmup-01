// Local meter: forwards to the vault and counts wire bytes the vault's way
// (target bytes + body bytes + 64 per request), exactly as server.mjs line 567 does.
import { createServer, request } from "node:http";

const UP = { host: "127.0.0.1", port: Number(process.argv[2]) };
let wire = 0;
let requests = 0;

const server = createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks).toString("utf8");
    requests += 1;
    wire += Buffer.byteLength(req.url) + Buffer.byteLength(body) + 64;
    process.stdout.write(`meter: ${req.method} ${req.url} target=${Buffer.byteLength(req.url)} body=${Buffer.byteLength(body)} wire=${wire} reqs=${requests}\n`);
    const up = request(
      { host: UP.host, port: UP.port, method: req.method, path: req.url, headers: req.headers },
      (ur) => {
        res.writeHead(ur.statusCode, ur.headers);
        ur.pipe(res);
      }
    );
    up.on("error", (e) => {
      res.writeHead(502);
      res.end(String(e.message));
    });
    if (body.length > 0) up.write(body);
    up.end();
  });
});

server.listen(Number(process.argv[3]), "127.0.0.1", () => {
  process.stdout.write(`meter listening on ${process.argv[3]}, vault at ${UP.port}\n`);
});
process.on("SIGINT", () => {
  process.stdout.write(`meter total: requests=${requests} wire=${wire}\n`);
  process.exit(0);
});
