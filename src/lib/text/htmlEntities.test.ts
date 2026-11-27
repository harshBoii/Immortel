import { describe, expect, it } from "vitest";
import { decodeEntities } from "./htmlEntities";

describe("decodeEntities", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeEntities("Free GST Billing &amp; POS Software, PC &amp; Mobile")).toBe("Free GST Billing & POS Software, PC & Mobile");
    expect(decodeEntities("Pharmacy Inventory: Lots &#38; Expiry &#x2013; 2026")).toBe("Pharmacy Inventory: Lots & Expiry – 2026");
    expect(decodeEntities("Tom&rsquo;s &quot;best&quot; list")).toBe("Tom’s \"best\" list");
  });
  it("leaves plain text and unknown entities alone", () => {
    expect(decodeEntities("A & B")).toBe("A & B");
    expect(decodeEntities("&unknown;")).toBe("&unknown;");
    expect(decodeEntities(null)).toBeNull();
  });
});
