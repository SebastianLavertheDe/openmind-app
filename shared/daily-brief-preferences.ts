import { z } from "zod";
import defaults from "../config/skill-library/packages/_shared/brief_defaults.json";

export const SUMMARY_FIELDS = ["translated_title", "summary", "key_points", "category", "score"] as const;
export const SummaryPromptSchema = z.object({
  instructions: z.string().max(12000),
  fields: z.object({
    translated_title: z.string().max(4000), summary: z.string().max(4000),
    key_points: z.string().max(4000), category: z.string().max(4000), score: z.string().max(4000)
  }).strict()
}).strict();
export type SummaryPrompt = z.infer<typeof SummaryPromptSchema>;
export const DEFAULT_SUMMARY_PROMPT: SummaryPrompt = SummaryPromptSchema.parse(defaults.summaryPrompt);
export const DailyBriefPreferencesSchema = z.object({
  schemaVersion: z.literal(1), revision: z.number().int().nonnegative(), text: z.string().max(12000), updatedAt: z.string().nullable(),
  summaryPrompt: SummaryPromptSchema.optional()
});
export const SaveDailyBriefPreferencesSchema = z.object({
  revision: z.number().int().nonnegative(), text: z.string().trim().max(12000),
  summaryPrompt: SummaryPromptSchema.optional()
}).strict();
export type DailyBriefPreferences = z.infer<typeof DailyBriefPreferencesSchema>;
export type SaveDailyBriefPreferences = z.infer<typeof SaveDailyBriefPreferencesSchema>;

/** Supply defaults for missing or blank summary instructions. */
export function resolveDailyBriefPreferences(value: DailyBriefPreferences) {
  const prompt = value.summaryPrompt;
  return {
    schemaVersion: value.schemaVersion,
    revision: value.revision,
    text: value.text,
    updatedAt: value.updatedAt,
    summaryPrompt: {
      instructions: prompt?.instructions.trim() || DEFAULT_SUMMARY_PROMPT.instructions,
      fields: Object.fromEntries(SUMMARY_FIELDS.map(key => [key, prompt?.fields[key].trim() || DEFAULT_SUMMARY_PROMPT.fields[key]])) as SummaryPrompt["fields"]
    }
  };
}

export function summaryPromptContext(prompt: SummaryPrompt): string {
  return [prompt.instructions, ...SUMMARY_FIELDS.map(key => `${key}: ${prompt.fields[key]}`)].join("\n\n");
}
