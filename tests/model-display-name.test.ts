import { describe, expect, it } from "vitest";
import { buildRawModelLookup, modelConfig, processModels } from "../src/models/processing.js";

describe("collapsed model display names", () => {
  it.each([
    ["gemini-4-neon-medium", "Gemini 4 Neon Medium", "Gemini 4 Neon"],
    ["gemini-4-neon-high", "Gemini 4 Neon (High)", "Gemini 4 Neon"],
    ["gemini-4-neon-medium", "Gemini 4 Neon", "Gemini 4 Neon"],
    ["gpt-5.5-1m-extra-high", "GPT-5.5 1M Extra High", "GPT-5.5 1M"],
    ["gpt-5.5-xhigh-fast", "GPT-5.5 Xhigh Fast", "GPT-5.5 Fast"],
    ["gpt-5.5-max-medium-fast", "GPT-5.5 Max Medium Fast", "GPT-5.5 Max Fast"],
    [
      "claude-opus-4-7-thinking-medium-fast",
      "Claude Opus 4.7 Medium Thinking Fast",
      "Claude Opus 4.7 Thinking Fast",
    ],
    [
      "claude-fable-5-2-medium-fast",
      "Claude Fable 5.2 Medium Fast (NO ZDR)",
      "Claude Fable 5.2 Fast (NO ZDR)",
    ],
    ["gpt-5.1-codex-max-high", "GPT-5.1 Codex Max High", "GPT-5.1 Codex Max"],
    ["gpt-5.1-codex-max-high", "GPT-5.1 Codex Max", "GPT-5.1 Codex Max"],
  ])("removes only the collapsed effort label from %s", (id, name, expected) => {
    const input = { id, name, reasoning: true, contextWindow: 200_000, maxTokens: 64_000 };
    const models = processModels([input]);
    expect(modelConfig(models[0]!)).toMatchObject({ name: expected, reasoning: true });
    expect(Object.values(buildRawModelLookup(models).get(models[0]!.id)!)).toEqual(
      expect.arrayContaining([expect.objectContaining({ modelId: id })]),
    );
    expect(input.name).toBe(name);
  });

  it("leaves uncollapsed model names alone", () => {
    const [model] = processModels([
      {
        id: "custom-model",
        name: "Custom Medium",
        reasoning: false,
        contextWindow: 200_000,
        maxTokens: 64_000,
      },
    ]);
    expect(model!.name).toBe("Custom Medium");
  });
});
