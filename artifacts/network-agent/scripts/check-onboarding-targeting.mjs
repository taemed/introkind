import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const vite = await createServer({ configFile: new URL("../vite.config.ts", import.meta.url).pathname, server: { middlewareMode: true }, appType: "custom" });
try {
  const { OnboardingTargeting } = await vite.ssrLoadModule("/src/components/onboarding-targeting.tsx");
  const { CITIES, INDUSTRIES, targetingTokens, toggleTargeting, addCustomTargeting } = await vite.ssrLoadModule("/src/lib/onboarding-targeting.ts");
  assert.ok(CITIES.length >= 50);
  assert.ok(INDUSTRIES.length >= 30);
  assert.ok(CITIES.includes("Cairo") && CITIES.includes("Singapore") && CITIES.includes("São Paulo"));
  assert.ok(INDUSTRIES.includes("Biotech") && INDUSTRIES.includes("Logistics"));
  assert.equal(toggleTargeting("London, Cairo", "Worldwide", "Worldwide"), "Worldwide");
  assert.equal(toggleTargeting("Worldwide", "Tokyo", "Worldwide"), "Tokyo");
  assert.equal(toggleTargeting("London", "london", "Worldwide"), "");
  assert.deepEqual(targetingTokens("London, london, , Cairo"), ["London", "Cairo"]);
  assert.equal(addCustomTargeting("Worldwide", "Edinburgh, Middle East", "Worldwide", 500).value, "Edinburgh, Middle East");
  assert.equal(addCustomTargeting("London", "London, london", "Worldwide", 500).value, "London");
  assert.equal(addCustomTargeting("Climate", "Any industry", "Any industry", 1000).value, "Any industry");
  assert.equal(addCustomTargeting("Anyone relevant", "Hospital directors", "Anyone relevant", 2000).value, "Hospital directors");
  assert.ok(addCustomTargeting("London", " ", "Worldwide", 500).error);
  const tooLong = addCustomTargeting("London", "x".repeat(501), "Worldwide", 500);
  assert.ok(tooLong.error);
  assert.equal(tooLong.value, "London", "length validation does not silently remove existing choices");
  for (const props of [
    { id: "cities", title: "Cities and regions", options: CITIES, broadOption: "Worldwide", value: "Edinburgh, Cairo", maxLength: 500 },
    { id: "industries", title: "Industries", options: INDUSTRIES, broadOption: "Any industry", value: "Marine conservation", maxLength: 1000 },
    { id: "icps", title: "People / ideal customer profiles (ICPs)", options: ["Founders", "CTOs"], broadOption: "Anyone relevant", value: "Hospital directors", maxLength: 2000 },
  ]) {
    const saved = JSON.parse(JSON.stringify({ [props.id]: props.value }));
    const html = renderToStaticMarkup(React.createElement(OnboardingTargeting, { ...props, value: saved[props.id], onChange() {}, placeholder: "Add your own" }));
    assert.ok(html.includes(props.broadOption));
    for (const value of targetingTokens(props.value)) assert.ok(html.includes(value), `saved custom/selected ${props.id} remains visible`);
    assert.ok(html.includes(`input-custom-${props.id}`));
    assert.ok(html.includes(`add-custom-${props.id}`));
    assert.match(html, /aria-pressed="true"/);
  }
  console.log("Onboarding targeting checks passed: international suggestions, broad/exclusive choices, custom additions, case-insensitive deduplication, removal, field limits and restored selections.");
} finally { await vite.close(); }
