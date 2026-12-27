import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { getSoyoDb, setAddonEnabled } from "../app/lib/soyo-db";
import { listAddons } from "../app/lib/addons/registry";
import { getYumeSourceList } from "../app/lib/addons/yume-addon";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "soyo-addons-"));
process.env.DATA_DIR = tmpDir;

describe("Stremio addon registry", () => {
  after(() => {
    try {
      getSoyoDb().close();
    } catch {
      // ignore
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("lists all 4 core addons with yume disabled by default", () => {
    const addons = listAddons();
    assert.equal(addons.length, 4);
    const yume = addons.find((a) => a.id === "yume");
    assert.ok(yume);
    assert.equal(yume.enabled, false);
  });

  it("enables all Yume sources for global search by default", () => {
    const sources = getYumeSourceList();
    assert.ok(sources.length >= 80);
    assert.equal(
      sources.every((s) => s.searchEnabled),
      true
    );
  });

  it("reflects addon enable/disable toggles in listAddons()", () => {
    setAddonEnabled("yume", true);
    const afterOn = listAddons().find((a) => a.id === "yume");
    assert.equal(afterOn?.enabled, true);
    setAddonEnabled("yume", false);
  });
});
