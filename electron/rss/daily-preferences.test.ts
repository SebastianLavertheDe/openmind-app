import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SUMMARY_PROMPT, SaveDailyBriefPreferencesSchema } from "../../shared/daily-brief-preferences";
import { dailyPreferencesContext, readDailyPreferences } from "./daily-preferences";
import { RssRepository } from "./rss-repository";

const roots: string[] = [];
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "brief-prompts-")); roots.push(root);
  return { root, file: path.join(root, ".agent/preferences/daily-brief.json"), repository: new RssRepository(root, { schemaVersion: 1, sources: [], adapters: [] }) };
}
afterEach(() => roots.splice(0).forEach(root => fs.rmSync(root, { recursive: true, force: true })));

describe("editable brief rules", () => {
  it.each(["", "My existing preferences"])("resolves legacy defaults without overwriting preferences (%s)", text => {
    const { root, file, repository } = fixture();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const legacy = JSON.stringify({ schemaVersion: 1, revision: 7, text, updatedAt: null });
    fs.writeFileSync(file, legacy);
    expect(repository.preferences()).toEqual({ schemaVersion: 1, revision: 7, text, updatedAt: null, summaryPrompt: DEFAULT_SUMMARY_PROMPT });
    expect(readDailyPreferences(root)).toEqual(repository.preferences());
    expect(fs.readFileSync(file, "utf8")).toBe(legacy);
  });
  it("uses and displays the legacy defaults for a new content root", () => {
    const { root, repository, file } = fixture();
    expect(repository.preferences()).toMatchObject({ revision: 0, text: "", summaryPrompt: DEFAULT_SUMMARY_PROMPT });
    expect(dailyPreferencesContext(root)).toContain(DEFAULT_SUMMARY_PROMPT.instructions);
    expect(fs.existsSync(file)).toBe(false);
  });
  it("preserves the summary prompt when editing additional preferences and restores blank fields", () => {
    const { repository, root } = fixture();
    const summaryPrompt = { ...DEFAULT_SUMMARY_PROMPT, instructions: "Use precise English.", fields: { ...DEFAULT_SUMMARY_PROMPT.fields, summary: "Three short sentences." } };
    repository.savePreferences({ revision: 0, text: "Keep my preferences", summaryPrompt });
    expect(readDailyPreferences(root)).toMatchObject({ revision: 1, summaryPrompt });
    expect(dailyPreferencesContext(root)).toContain("Three short sentences.");
    expect(dailyPreferencesContext(root)).toContain("Keep my preferences");
    const olderClient = repository.savePreferences({ revision: 1, text: "New extra preferences" });
    expect(olderClient.summaryPrompt).toEqual(summaryPrompt);
    expect(() => repository.savePreferences({ revision: 1, text: "Stale" })).toThrow(/changed/);
    const restored = repository.savePreferences({ revision: 2, text: "", summaryPrompt: { ...summaryPrompt, fields: { ...summaryPrompt.fields, summary: "  " } } });
    expect(restored.summaryPrompt.instructions).toBe(summaryPrompt.instructions);
    expect(restored.summaryPrompt.fields.summary).toBe(DEFAULT_SUMMARY_PROMPT.fields.summary);
  });
  it("rejects renamed, missing and added summary fields at the IPC boundary", () => {
    const fields = { ...DEFAULT_SUMMARY_PROMPT.fields };
    const { summary, ...missing } = fields;
    for (const invalid of [{ ...missing, abstract: summary }, missing, { ...fields, keep: "Always keep" }]) {
      expect(SaveDailyBriefPreferencesSchema.safeParse({ revision: 0, text: "", summaryPrompt: { instructions: "Any requirements", fields: invalid } }).success).toBe(false);
    }
  });
  it("keeps summary settings from a legacy file and omits retired fields on the next save", () => {
    const { repository, file, root } = fixture();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const summaryPrompt = { ...DEFAULT_SUMMARY_PROMPT, instructions: "Write the summary in English." };
    const preferences = { schemaVersion: 1, revision: 4, text: "Existing preference", updatedAt: null, summaryPrompt };
    fs.writeFileSync(file, JSON.stringify({
      ...preferences, topicRules: "Old rules", topicPrompt: "Old prompt", topicPlatforms: [{ id: "a", name: "A", prompt: "Old platform" }]
    }));
    expect(readDailyPreferences(root)).toEqual(preferences);
    expect(dailyPreferencesContext(root)).not.toContain("Old");
    repository.savePreferences({ revision: 4, text: "New preference" });
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
      ...preferences, revision: 5, text: "New preference", updatedAt: expect.any(String)
    });
  });
});
