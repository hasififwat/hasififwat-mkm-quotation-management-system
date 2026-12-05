import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const sourceFiles = (directory) => fs.readdirSync(path.join(root, directory), { recursive: true })
  .filter((file) => /\.[cm]?tsx?$/.test(file))
  .map((file) => path.posix.join(directory, file))
  .sort();

const routes = sourceFiles("src/app").flatMap((source) => {
  const match = source.match(/^src\/app\/(.*?)(page|route)\.tsx?$/);
  if (!match || (match[1] && !match[1].endsWith("/"))) return [];
  const pieces = match[1].split("/").filter((part) => part && !/^\(.+\)$/.test(part));
  return [{ route: "/" + pieces.join("/"), kind: match[2], source }];
});

const registrationKinds = new Set(["query", "mutation", "action", "internalQuery", "internalMutation", "internalAction", "httpAction"]);
const operations = sourceFiles("convex").filter((file) => !file.startsWith("convex/_generated/"))
  .flatMap((source) => {
    const file = ts.createSourceFile(source, fs.readFileSync(path.join(root, source), "utf8"), ts.ScriptTarget.Latest, true);
    const moduleName = source.slice("convex/".length, -".ts".length);
    const exports = file.statements.filter((statement) => ts.isVariableStatement(statement)
      && statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword));
    return exports.flatMap((statement) => statement.declarationList.declarations.flatMap((declaration) => {
      if (!declaration.initializer || !ts.isCallExpression(declaration.initializer)) return [];
      const kind = declaration.initializer.expression.getText(file);
      if (registrationKinds.has(kind)) return [{ name: moduleName + ":" + declaration.name.getText(file), kind, source }];
      if (kind !== "convexAuth" || !ts.isObjectBindingPattern(declaration.name)) return [];
      return declaration.name.elements
        .map((element) => element.name.getText(file))
        .filter((name) => name !== "auth")
        .map((name) => ({ name: moduleName + ":" + name, kind, source }));
    }));
  });
console.log(JSON.stringify({ routes, operations }, null, 2));
