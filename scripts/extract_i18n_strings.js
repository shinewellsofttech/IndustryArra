const fs = require("fs");
const path = require("path");
const parser = require("../node_modules/@babel/parser");
const traverse = require("../node_modules/@babel/traverse").default;

const SRC_JSX = "d:\\Kuljeet\\Industry\\IndustryArra\\src\\jsx";
const ACTIVE_DIRS = [
  "layouts",
  "NewReportingSystem",
  "Reports",
  "Supervisor",
  "Masters",
  "components\\Dashboard",
  "pages",
];

// Exclude template/print/helper files whose raw barcode strings shouldn't be wrapped blindly
const SKIP_FILES = new Set(["BarcodeHelper.js"]);
const UI_ATTRS = new Set(["placeholder", "title", "label", "aria-label", "alt"]);

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(js|jsx)$/i.test(entry.name) && !SKIP_FILES.has(entry.name)) out.push(full);
  }
  return out;
}

function isHumanText(raw) {
  if (!raw) return false;
  const s = raw.replace(/\s+/g, " ").trim();
  if (s.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(s)) return false; // needs >=2 English letters
  if (/^(https?:\/\/|#|rgb|rgba|\d+(\.\d+)?(px|rem|em|%|vh|vw)?$)/i.test(s)) return false;
  if (/^(fa-|btn-|col-|row|d-flex|justify-|align-|spinner-|badge-)/i.test(s)) return false;
  if (/^[a-z0-9_.-]+$/i.test(s) && s.includes("_")) return false; // snake_case identifiers
  return true;
}

const files = ACTIVE_DIRS.flatMap((d) => walk(path.join(SRC_JSX, d)));
const uniqueStrings = new Map(); // text -> Set(files)
const perDirCounts = {};

for (const file of files) {
  const rel = path.relative(SRC_JSX, file);
  const topDir = rel.split(path.sep)[0];
  perDirCounts[topDir] = (perDirCounts[topDir] || { files: 0, strings: 0 });
  perDirCounts[topDir].files++;

  const code = fs.readFileSync(file, "utf8");
  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: "module",
      plugins: ["jsx", "classProperties", "optionalChaining", "nullishCoalescingOperator", "objectRestSpread"],
    });
  } catch (e) {
    console.warn("Parse error:", rel, e.message);
    continue;
  }

  const record = (txt) => {
    const clean = txt.replace(/\s+/g, " ").trim();
    if (!isHumanText(clean)) return;
    if (!uniqueStrings.has(clean)) uniqueStrings.set(clean, new Set());
    uniqueStrings.get(clean).add(rel);
    perDirCounts[topDir].strings++;
  };

  traverse(ast, {
    JSXText(p) {
      if (p.parentPath?.node?.openingElement?.name?.name === "style") return;
      record(p.node.value);
    },
    JSXAttribute(p) {
      const attrName = p.node.name?.name;
      if (!UI_ATTRS.has(attrName)) return;
      if (p.node.value?.type === "StringLiteral") record(p.node.value.value);
    },
    CallExpression(p) {
      const callee = p.node.callee;
      const isToast =
        callee?.type === "MemberExpression" &&
        callee.object?.name === "toast" &&
        ["success", "error", "warning", "info"].includes(callee.property?.name);
      const isAlert = callee?.type === "Identifier" && ["alert", "confirm"].includes(callee.name);
      if ((isToast || isAlert) && p.node.arguments[0]?.type === "StringLiteral") {
        record(p.node.arguments[0].value);
      }
    },
  });
}

const outPath = "C:\\Users\\user\\.gemini\\antigravity\\brain\\0f485432-9ed5-4b4b-85c0-aae59bd2a613\\scratch\\extracted_strings.json";
const sorted = [...uniqueStrings.entries()]
  .map(([text, fileSet]) => ({ text, count: fileSet.size, files: [...fileSet].slice(0, 5) }))
  .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));

fs.writeFileSync(outPath, JSON.stringify({ totalFiles: files.length, uniqueCount: sorted.length, perDirCounts, strings: sorted }, null, 2));
console.log("Scanned files:", files.length);
console.log("Unique human UI strings:", sorted.length);
console.log("Per folder summary:", perDirCounts);
