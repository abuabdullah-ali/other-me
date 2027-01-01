import assert from "node:assert/strict";
import { test } from "node:test";
import { money, shortMoney, showIn } from "../public/money.js";

test("writes amounts in dollars, or in the currency of the savings", () => {
  assert.equal(money(1939), "$1,939");
  showIn({ code: "NGN", perUsd: 1389 });
  assert.equal(money(1939), "₦2,690,000");
  assert.equal(shortMoney(3600), "₦5.00M");
  assert.equal(shortMoney(400), "₦555,600");
  showIn();
  assert.equal(shortMoney(3600), "$3,600");
});
