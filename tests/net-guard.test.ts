import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSafeRemoteUrl, isBlockedIp } from "../app/lib/yume/net-guard";

describe("net-guard SSRF protection", () => {
  it("blocks private, loopback, and link-local IPs", () => {
    assert.equal(isBlockedIp("127.0.0.1"), true);
    assert.equal(isBlockedIp("10.0.0.5"), true);
    assert.equal(isBlockedIp("172.16.0.1"), true);
    assert.equal(isBlockedIp("192.168.1.10"), true);
    assert.equal(isBlockedIp("169.254.169.254"), true);
    assert.equal(isBlockedIp("::1"), true);
    assert.equal(isBlockedIp("fe80::1"), true);
  });

  it("allows public IPv4 addresses", () => {
    assert.equal(isBlockedIp("8.8.8.8"), false);
    assert.equal(isBlockedIp("1.1.1.1"), false);
  });

  it("rejects non-HTTP protocols and local hostnames", async () => {
    await assert.rejects(() => assertSafeRemoteUrl("file:///etc/passwd"));
    await assert.rejects(() => assertSafeRemoteUrl("http://localhost:3000"));
    await assert.rejects(() => assertSafeRemoteUrl("http://192.168.1.1/admin"));
    await assert.rejects(() => assertSafeRemoteUrl("http://nas.local:8080"));
  });

  it("allows public IP URLs", async () => {
    const parsed = await assertSafeRemoteUrl("https://1.1.1.1/dns-query");
    assert.equal(parsed.hostname, "1.1.1.1");
  });
});
