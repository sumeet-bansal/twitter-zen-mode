import { join } from "node:path";

function openssl(command: string): void {
  const { exitCode, stderr } = Bun.spawnSync(["openssl", ...command.split(" ")]);
  if (exitCode !== 0) throw new Error(`openssl failed: ${stderr.toString()}`);
}

export interface LocalX {
  readonly port: number;
  /** PEM file of the authority that signed the certificate for x.com. */
  readonly authority: string;
  stop(): Promise<void>;
}

/**
 * Serves the fixture over HTTPS as x.com, with a certificate signed by an authority made for this
 * run. Playwright can answer a page's requests itself; Firefox-based browsers need a real server.
 */
export function serveLocalX(folder: string): LocalX {
  const key = join(folder, "key.pem");
  const certificate = join(folder, "certificate.pem");
  const authorityKey = join(folder, "authority-key.pem");
  const authority = join(folder, "authority.pem");
  const create = "req -x509 -newkey rsa:2048 -nodes -days 2";
  openssl(`${create} -subj /CN=twitter-zen-mode-tests -keyout ${authorityKey} -out ${authority}`);
  openssl(
    `${create} -subj /CN=x.com -addext subjectAltName=DNS:x.com` +
      ` -addext basicConstraints=critical,CA:FALSE -CA ${authority} -CAkey ${authorityKey}` +
      ` -keyout ${key} -out ${certificate}`,
  );
  const fixture = Bun.file(join(import.meta.dir, "fixtures/x.html"));
  const server = Bun.serve({
    port: 0,
    tls: { key: Bun.file(key), cert: Bun.file(certificate) },
    fetch: () => new Response(fixture),
  });
  return { port: server.port ?? 0, authority, stop: () => server.stop(true) };
}
