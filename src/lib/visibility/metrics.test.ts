import { describe, expect, it } from "vitest";
import {
  computeAllMetrics,
  computeScopeMetrics,
  consistencyFor,
  dataLevel,
  wilson,
  type AnswerForMetrics,
} from "./metrics";

const subjects = [
  { name: "Acme", isSelf: true },
  { name: "Vyapar", isSelf: false },
];

function ans(i: number, opts: Partial<AnswerForMetrics> = {}): AnswerForMetrics {
  return {
    id: `a${i}`,
    promptId: `p${i % 4}`,
    engine: "CHATGPT",
    sampleIndex: i % 3,
    runBatchId: "b1",
    ownCited: false,
    mentions: {},
    ...opts,
  };
}

describe("wilson", () => {
  it("matches the textbook interval for 18/120 at 90%", () => {
    const r = wilson(18, 120)!;
    // Hand-computed: p=0.15, z²=2.706 → centre 0.15772, half-width 0.05359
    expect(r.low).toBeCloseTo(0.1041, 3);
    expect(r.high).toBeCloseTo(0.2113, 3);
  });
  it("stays within [0,1] at the edges and is null for n=0", () => {
    expect(wilson(0, 10)!.low).toBe(0);
    expect(wilson(10, 10)!.high).toBe(1);
    expect(wilson(0, 0)).toBeNull();
  });
});

describe("dataLevel thresholds", () => {
  it("none / insufficient / thin / ok", () => {
    expect(dataLevel(0)).toBe("none");
    expect(dataLevel(9)).toBe("insufficient");
    expect(dataLevel(10)).toBe("thin");
    expect(dataLevel(29)).toBe("thin");
    expect(dataLevel(30)).toBe("ok");
  });
});

describe("computeScopeMetrics", () => {
  const answers: AnswerForMetrics[] = Array.from({ length: 40 }, (_, i) =>
    ans(i, {
      ownCited: i < 4,
      mentions: {
        ...(i < 10 ? { Acme: i < 5 ? 2 : null } : {}),
        ...(i < 30 ? { Vyapar: 1 } : {}),
      },
    })
  );

  it("mention rate, SOV counted once per answer, own citations", () => {
    const [acme, vyapar] = computeScopeMetrics(answers, subjects, "CHATGPT");
    expect(acme.n).toBe(40);
    expect(acme.mentions).toBe(10);
    expect(acme.mentionRate).toBeCloseTo(0.25);
    expect(acme.sov).toBeCloseTo(10 / 40);
    expect(vyapar.sov).toBeCloseTo(30 / 40);
    expect(acme.ownCitations).toBe(4);
    expect(acme.ownCitationRate).toBeCloseTo(0.1);
    expect(vyapar.ownCitationRate).toBeNull();
    expect(acme.level).toBe("ok");
  });

  it("hides avg position below 10 ranked mentions", () => {
    const [acme, vyapar] = computeScopeMetrics(answers, subjects, null);
    expect(acme.rankedMentions).toBe(5);
    expect(acme.avgPosition).toBeNull();
    expect(vyapar.avgPosition).toBe(1);
  });

  it("is deterministic: recomputing gives identical output", () => {
    expect(computeAllMetrics(answers, subjects)).toEqual(computeAllMetrics([...answers], subjects));
  });

  it("splits per engine plus an all-engines scope", () => {
    const mixed = [...answers, ...answers.map((a, i) => ({ ...a, id: `c${i}`, engine: "CLAUDE" as const }))];
    const rows = computeAllMetrics(mixed, subjects);
    expect(rows.filter((r) => r.engine === null)).toHaveLength(2);
    expect(rows.filter((r) => r.engine === "CHATGPT")).toHaveLength(2);
    expect(rows.find((r) => r.engine === null && r.isSelf)!.n).toBe(80);
  });
});

describe("consistency", () => {
  it("is 1 when all k samples agree, lower when they split", () => {
    const agree = [0, 1, 2].map((k) => ans(k, { promptId: "p", sampleIndex: k, mentions: { Acme: null } }));
    expect(consistencyFor(agree, "Acme").mean).toBe(1);
    const split = [0, 1, 2].map((k) =>
      ans(k, { promptId: "p", sampleIndex: k, mentions: k === 0 ? { Acme: null } : {} })
    );
    expect(consistencyFor(split, "Acme").mean).toBeCloseTo(2 / 3);
  });
  it("ignores single-sample cells", () => {
    expect(consistencyFor([ans(1, { mentions: { Acme: 1 } })], "Acme").mean).toBeNull();
  });
});
