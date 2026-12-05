import { describe, expect, it } from "vitest";
import { estimateModelCost } from "../src/models/cost.js";
import { FALLBACK_MODELS, augmentCursorModels } from "../src/models/parameterized.js";
import { buildRawModelLookup, modelConfig, processModels } from "../src/models/processing.js";
import type { CursorParameterizedModel } from "../src/client/cursor-wire.js";
import { resolveRequestedModelId } from "../src/stream/model-routing.js";
import liveCatalog from "./fixtures/gemini-neon-catalog.json" with { type: "json" };

describe("Gemini 4 Neon", () => {
  it("is available offline without inventing effort or max-mode wire variants", () => {
    const neon = processModels(FALLBACK_MODELS).find((m) => m.id === "gemini-4-neon");
    expect(neon).toBeDefined();
    expect(modelConfig(neon!)).toMatchObject({
      id: "gemini-4-neon",
      contextWindow: 200_000,
      maxTokens: 64_000,
      input: ["text", "image"],
      reasoning: false,
    });
    expect(neon?.requestedModelId).toBeUndefined();
    expect(FALLBACK_MODELS.some((m) => m.id.startsWith("gemini-4-neon-"))).toBe(false);
  });

  it.each(["gemini-4-neon", "gemini-4-neon-high", "gemini-4-neon-1m-high"])(
    "uses documented pricing for %s",
    (id) => {
      expect(estimateModelCost(id)).toEqual({
        input: 3,
        output: 15,
        cacheRead: 0.15,
        cacheWrite: 0,
      });
    },
  );

  it("keeps older Gemini prices unchanged", () => {
    expect(estimateModelCost("gemini-3.1-pro").input).toBe(2);
    expect(estimateModelCost("gemini-3-flash").input).toBe(0.5);
  });

  it.each([
    ["gemini-4-neon", "300k", 300_000, false],
    ["gemini-4-neon-1m", "1m", 1_000_000, true],
    ["gemini-4-neon-max", "300k", 300_000, true],
  ] as const)("maps live reasoning_effort metadata for %s", (id, context, window, maxMode) => {
    // Sanitized Neon-only response from authenticated discovery, not invented variants.
    const models = processModels(
      augmentCursorModels(liveCatalog.rawModels, liveCatalog.parameterizedModels),
    );
    const model = models.find((m) => m.id === id);
    expect(model).toBeDefined();
    expect(modelConfig(model!)).toMatchObject({
      name:
        id === "gemini-4-neon-1m"
          ? "Gemini 4 Neon 1M"
          : id === "gemini-4-neon-max"
            ? "Gemini 4 Neon Max"
            : "Gemini 4 Neon",
      reasoning: true,
      contextWindow: window,
      thinkingLevelMap: {
        off: null,
        minimal: null,
        low: "low",
        medium: "medium",
        high: "high",
        xhigh: "xhigh",
        max: null,
      },
    });
    const routing = buildRawModelLookup(models);
    for (const level of ["low", "medium", "high", "xhigh"]) {
      expect(resolveRequestedModelId({ id: model!.id }, level, routing)).toMatchObject({
        modelId: "gemini-4-neon",
        maxMode,
        parameters: [
          { id: "context", value: context },
          { id: "reasoning_effort", value: level },
        ],
      });
    }
  });

  it("uses discovered context and effort variants rather than hardcoded routes", () => {
    // Synthetic metadata: only expose these controls if the server advertises them.
    const metadata: CursorParameterizedModel = {
      name: "gemini-4-neon",
      clientDisplayName: "Gemini 4 Neon",
      supportsImages: true,
      supportsMaxMode: true,
      contextTokenLimit: 200_000,
      contextTokenLimitForMaxMode: 1_000_000,
      variants: [
        { isMaxMode: false, parameters: [{ id: "effort", value: "high" }] },
        {
          isMaxMode: true,
          parameters: [
            { id: "context", value: "1m" },
            { id: "effort", value: "high" },
          ],
        },
      ],
    };
    const models = processModels(augmentCursorModels([], [metadata]));
    const extended = models.find((m) => m.id === "gemini-4-neon-1m");
    expect(extended?.contextWindow).toBe(1_000_000);
    expect(buildRawModelLookup(models).get("gemini-4-neon-1m")?.high).toMatchObject({
      modelId: "gemini-4-neon",
      requestedMaxMode: true,
      parameters: expect.arrayContaining([{ id: "effort", value: "high" }]),
    });
  });
});
