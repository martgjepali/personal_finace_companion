import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { demoLedger } from "@/lib/demo-ledger";
import { DEFAULT_CONFIG } from "@/lib/ai/rules";

// A stand-in for the Claude API: no key, no network, no cost.
const create = vi.fn();
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 500;
  }
  class AuthenticationError extends APIError {}
  class RateLimitError extends APIError {}
  class Anthropic {
    static APIError = APIError;
    static AuthenticationError = AuthenticationError;
    static RateLimitError = RateLimitError;
    messages = { create };
  }
  return { default: Anthropic };
});

const { askModel } = await import("./haiku");
const ledger = demoLedger(new Date(2026, 11, 16));
const config = { ...DEFAULT_CONFIG, engine: "ai" as const, rules: [{ keywords: ["vacation"], reply: "Save 10,000 L a month." }] };
const reply = (content: unknown[], stop_reason = "end_turn") => ({ content, stop_reason });

describe("askModel (Claude Haiku)", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    create.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("does nothing without a key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await askModel("hi", [], ledger, "ALL", config, "en")).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it("lets the app compute the numbers when the model picks a calculator", async () => {
    create.mockResolvedValue(
      reply([{ type: "tool_use", id: "t1", name: "can_afford", input: { amount: 30000, currency: "ALL" } }], "tool_use"),
    );
    const r = await askModel("is a 30k phone ok?", [], ledger, "ALL", config, "en");
    expect(r?.reply.intent).toBe("afford");
    expect(r?.reply.lines[0].key).toBe("affordYes");
    expect(r?.memo).toContain("can_afford");
  });

  it("never sends names, labels or ids, and passes the owner's instructions", async () => {
    create.mockResolvedValue(reply([{ type: "text", text: "Sure." }]));
    await askModel("hello", [], ledger, "ALL", config, "sq");
    const req = create.mock.calls[0][0];
    const sent = JSON.stringify(req.messages);
    expect(sent).not.toMatch(/demo\./); // sample labels are demo.* keys
    // Ids, except the few sample ids that are also category names (which are allowed through).
    const categories = new Set(["home", "bills", "groceries", "subscriptions", "other"]);
    for (const x of [...ledger.accounts, ...ledger.flows, ...ledger.debts])
      if (!categories.has(x.id)) expect(sent).not.toContain(`"${x.id}"`);
    expect(req.model).toBe("claude-haiku-5-5");
    expect(req.system).toContain("vacation");
    expect(req.system).toContain("Albanian");
    expect(req.tools.every((t: { strict: boolean }) => t.strict)).toBe(true);
  });

  it("shows the model's own words for advice", async () => {
    create.mockResolvedValue(reply([{ type: "text", text: "Try setting aside about 10,000 L." }]));
    const r = await askModel("any tips?", [], ledger, "ALL", config, "en");
    expect(r?.reply.lines).toEqual([{ key: "custom", values: { text: "Try setting aside about 10,000 L." } }]);
  });

  it("falls back on a refusal or an error", async () => {
    create.mockResolvedValue(reply([], "refusal"));
    expect(await askModel("x", [], ledger, "ALL", config, "en")).toBeNull();
    create.mockRejectedValue(new Error("network"));
    expect(await askModel("x", [], ledger, "ALL", config, "en")).toBeNull();
  });

  it("ignores a bad price and keeps the conversation starting with the person", async () => {
    create.mockResolvedValue(
      reply([{ type: "tool_use", id: "t1", name: "can_afford", input: { amount: -5, currency: "ALL" } }], "tool_use"),
    );
    expect(
      await askModel(
        "x",
        [
          { role: "assistant", text: "earlier" },
          { role: "user", text: "q1" },
        ],
        ledger,
        "ALL",
        config,
        "en",
      ),
    ).toBeNull();
    expect(create.mock.calls[0][0].messages[0]).toEqual({ role: "user", content: "q1" });
  });
});
