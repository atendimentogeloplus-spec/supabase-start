import { test } from "node:test";
import assert from "node:assert/strict";
import { leadGeographyDistribution, phoneGeography } from "./lead-geography";

test("DDD 031 identifies Minas Gerais with or without the trunk prefix", () => {
  for (const phone of ["031 99999-1234", "(31) 3333-1234", "+55 (31) 99999-1234", "0055 31 99999-1234", "0 21 31 99999-1234"]) {
    assert.deepEqual(phoneGeography(phone), { ddd: "31", state: "Minas Gerais" });
  }
});

test("DDD 011 identifies São Paulo", () => {
  assert.deepEqual(phoneGeography("011 99999-1234"), { ddd: "11", state: "São Paulo" });
});

test("DDD 55 is not confused with the Brazilian country code", () => {
  assert.deepEqual(phoneGeography("55 99999-1234"), { ddd: "55", state: "Rio Grande do Sul" });
  assert.deepEqual(phoneGeography("+55 55 99999-1234"), { ddd: "55", state: "Rio Grande do Sul" });
});

test("Shared DDD 61 does not claim a unique state", () => {
  assert.deepEqual(phoneGeography("61 99999-1234"), { ddd: "61", state: "Distrito Federal / Goiás" });
});

test("Missing, local-only, foreign and unrecognized phones are not assigned a state", () => {
  for (const phone of [null, "", "99999-1234", "20 99999-1234", "+1 212 555 1234", "+351 912 345 678"]) {
    assert.equal(phoneGeography(phone), null);
  }
});

test("Each lead counts once, percentages use all leads and most frequent DDD comes first", () => {
  const result = leadGeographyDistribution([
    { phone: "11 99999-1234" }, { phone: "31 99999-1234" },
    { phone: "031 3333-1234" }, { phone: null },
  ]);
  assert.deepEqual(result, [
    { ddd: "31", state: "Minas Gerais", count: 2, percentage: 50 },
    { ddd: "11", state: "São Paulo", count: 1, percentage: 25 },
    { ddd: null, state: null, count: 1, percentage: 25 },
  ]);
  assert.deepEqual(leadGeographyDistribution([]), []);
});