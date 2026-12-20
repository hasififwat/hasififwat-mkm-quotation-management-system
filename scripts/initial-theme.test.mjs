import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { createElement, Fragment } from "react";
import { renderToString } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadComponent(fileName, mocks = {}) {
  const { outputText } = ts.transpileModule(readFileSync(fileName, "utf8"), {
    fileName,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: id => mocks[id] ?? require(id) }, { filename: fileName });
  return exports;
}

const { ThemeProvider } = loadComponent("src/features/theme/provider/ThemeProvider.tsx");
const { default: RootLayout } = loadComponent("src/app/layout.tsx", {
  "next/font/google": { Inter: () => ({ variable: "font-inter" }) },
  "@convex-dev/auth/nextjs/server": { ConvexAuthNextjsServerProvider: Fragment },
  "./globals.css": {},
  "./providers": { Providers: ThemeProvider },
});
const html = renderToString(createElement(RootLayout, null, createElement("main", null, "Route content")));

test("server HTML includes the route before hydration", () => {
  assert.match(html, /<main>Route content<\/main>/);
});

for (const system of ["light", "dark"]) {
  for (const saved of [null, "light", "dark", "invalid"]) {
    test(`theme before hydration with system ${system} and saved ${saved}`, () => {
      let dark = false;
      const classList = {
        toggle(name, enabled) {
          if (name === "dark") dark = enabled;
        },
      };
      const head = html.split("</head>")[0];
      for (const [, script] of head.matchAll(/<script\b[^>]*>(.*?)<\/script>/gs)) {
        runInNewContext(script, {
          document: { documentElement: { classList } },
          localStorage: { getItem: key => key === "theme" ? saved : null },
          matchMedia: query => ({ matches: query === "(prefers-color-scheme: dark)" && system === "dark" }),
        });
      }
      const expected = saved === "light" || saved === "dark" ? saved : system;
      assert.equal(dark, expected === "dark");
    });
  }
}
