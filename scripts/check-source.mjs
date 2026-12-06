/**
 * Source checks that TypeScript and the build can't make (`pnpm verify` runs
 * this first). Errors fail the run; warnings are printed only.
 *
 * Errors:
 * - A <form> without method="post" (or "get"). A server-rendered form can be
 *   submitted before the page's JavaScript loads; without a method the browser
 *   sends a GET and puts every field, passwords included, in the URL.
 * - A method="get" form with a password field.
 * Warnings:
 * - A page route without head() (no title or description for search engines).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const root = process.cwd();
const errors = [];
const warnings = [];
const EXPRESSION = "{expression}";

for (const file of walk(join(root, "src"))) {
  if (!/\.(tsx|jsx)$/.test(file) || file.includes("/components/ui/")) continue;
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  );
  visit(source, source, file);
  checkHead(source, file);
}

for (const message of warnings) console.warn(`warning: ${message}`);
for (const message of errors) console.error(`error: ${message}`);
if (errors.length) {
  console.error(
    `\ncheck-source: ${errors.length} error(s). Fix them, then run pnpm verify again.`
  );
  process.exit(1);
}
console.log(
  `check-source: ok${warnings.length ? ` (${warnings.length} warning(s))` : ""}`
);

function visit(node, source, file) {
  const opening = ts.isJsxElement(node)
    ? node.openingElement
    : ts.isJsxSelfClosingElement(node)
      ? node
      : null;
  if (opening && opening.tagName.getText(source) === "form") {
    const where = `${relative(root, file)}:${line(source, opening)}`;
    const method = attribute(opening, "method");
    if (method === undefined) {
      errors.push(`${where} <form> has no method. Add method="post".`);
    } else if (
      method === "get" &&
      ts.isJsxElement(node) &&
      hasPasswordField(node, source)
    ) {
      errors.push(
        `${where} a method="get" form has a password field. Use method="post".`
      );
    } else if (method !== "post" && method !== "get" && method !== EXPRESSION) {
      errors.push(`${where} <form method="${method}">: use method="post".`);
    }
  }
  ts.forEachChild(node, child => visit(child, source, file));
}

/** The attribute's lowercase string value, EXPRESSION for {an expression}, undefined when absent. */
function attribute(opening, name) {
  for (const attr of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attr) || attr.name.getText() !== name) continue;
    if (!attr.initializer) return "";
    if (ts.isStringLiteral(attr.initializer))
      return attr.initializer.text.toLowerCase();
    const expression = attr.initializer.expression;
    if (expression && ts.isStringLiteral(expression))
      return expression.text.toLowerCase();
    return EXPRESSION;
  }
  // {...props} may carry a method; don't guess.
  return opening.attributes.properties.some(ts.isJsxSpreadAttribute)
    ? EXPRESSION
    : undefined;
}

function hasPasswordField(node, source) {
  let found = false;
  const search = child => {
    const opening = ts.isJsxElement(child)
      ? child.openingElement
      : ts.isJsxSelfClosingElement(child)
        ? child
        : null;
    if (opening && attribute(opening, "type") === "password") found = true;
    if (!found) ts.forEachChild(child, search);
  };
  ts.forEachChild(node, search);
  return found;
}

function checkHead(source, file) {
  const path = relative(join(root, "src", "routes"), file);
  if (path.startsWith("..") || path.startsWith("api/")) return;
  const name = path.split("/").pop();
  // __root sets the defaults; _layout files (pathless) render no page of their own.
  if (name.startsWith("__") || name.startsWith("_")) return;
  const text = source.getFullText();
  if (/\bcomponent\s*:/.test(text) && !/\bhead\s*:/.test(text)) {
    warnings.push(
      `${relative(root, file)} has no head(): give the page its own title and description.`
    );
  }
}

function line(source, node) {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else yield full;
  }
}
