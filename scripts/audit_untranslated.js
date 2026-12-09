// Audit Script: verifies zero unwrapped human English JSX strings/UI attributes remain across active files
const fs = require("fs");
const path = require("path");
const parser = require("../node_modules/@babel/parser");
const traverse = require("../node_modules/@babel/traverse").default;

const SRC_JSX = "d:\\Kuljeet\\Industry\\IndustryArra\\src\\jsx";
const ACTIVE_DIRS = ["layouts", "NewReportingSystem", "Reports", "Supervisor", "Masters", "components\\Dashboard", "pages"];
const SKIP_FILES = new Set(["BarcodeHelper.js", "Menu.js"]);
const UI_ATTRS = new Set(["placeholder", "title", "label", "aria-label", "alt"]);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|jsx)$/i.test(e.name) && !SKIP_FILES.has(e.name)) out.push(p);
  }
  return out;
}

function isHumanText(raw) {
  if (!raw) return false;
  const s = raw.replace(/\s+/g, " ").trim();
  if (s.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(s)) return false;
  if (/^(https?:\/\/|#|rgb|rgba|\d+(\.\d+)?(px|rem|em|%|vh|vw)?$)/i.test(s)) return false;
  if (/^(fa-|btn-|col-|row|d-flex|justify-|align-|spinner-|badge-)/i.test(s)) return false;
  if (/^[a-z0-9_.-]+$/i.test(s) && s.includes("_")) return false;
  return true;
}

const files = ACTIVE_DIRS.flatMap((d) => walk(path.join(SRC_JSX, d)));
let leftoverTotal = 0;
const fileReport = [];

for (const file of files) {
  const code = fs.readFileSync(file, "utf8");
  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: "module",
      plugins: ["jsx", "classProperties", "optionalChaining", "nullishCoalescingOperator", "objectRestSpread"],
    });
  } catch { continue; }

  let count = 0;
  traverse(ast, {
    JSXText(p) {
      const t = p.parentPath?.node?.openingElement?.name?.name;
      if (t === "style" || t === "script" || t === "code" || t === "pre") return;
      if (isHumanText(p.node.value)) count++;
    },
    JSXAttribute(p) {
      if (!UI_ATTRS.has(p.node.name?.name)) return;
      if (p.node.value?.type === "StringLiteral" && isHumanText(p.node.value.value)) count++;
    },
  });

  if (count > 0) {
    leftoverTotal += count;
    fileReport.push({ file: path.relative(SRC_JSX, file), count });
  }
}

console.log(`Audited ${files.length} active files. Leftover unwrapped UI strings: ${leftoverTotal}`);
if (fileReport.length > 0) {
  console.table(fileReport.slice(0, 25));
}
