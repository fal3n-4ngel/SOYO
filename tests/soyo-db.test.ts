import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import {
  getSoyoDb,
  getSoyoSettings,
  isAddonEnabled,
  setAddonEnabled,
  setSoyoSetting,
} from "../app/lib/soyo-db";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "soyo-test-"));
process.env.DATA_DIR = tmpDir;

describe("soyo-db unified SQLite store", () => {
  after(() => {
    try {
      getSoyoDb().close();
    } catch {
      // ignore
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("seeds default addons with yume disabled by default", () => {
    getSoyoDb();
    assert.equal(isAddonEnabled("local"), true);
    assert.equal(isAddonEnabled("torrent"), true);
    assert.equal(isAddonEnabled("aniyomi"), true);
    assert.equal(isAddonEnabled("yume"), false);
  });

  it("toggles addon state and persists settings", () => {
    setAddonEnabled("yume", true);
    assert.equal(isAddonEnabled("yume"), true);
    setAddonEnabled("yume", false);
    assert.equal(isAddonEnabled("yume"), false);

    setSoyoSetting("blur_covers", "true");
    const settings = getSoyoSettings();
    assert.equal(settings.blur_covers, "true");
  });
});
