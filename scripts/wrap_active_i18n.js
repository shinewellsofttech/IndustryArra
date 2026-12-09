// Exact Byte-Offset AST i18n Wrapper (Preserves formatting, comments, logic & barcodes)
const fs = require("fs");
const path = require("path");
const parser = require("../node_modules/@babel/parser");
const traverse = require("../node_modules/@babel/traverse").default;

const SRC_ROOT = "d:\\Kuljeet\\Industry\\IndustryArra\\src";
const SRC_JSX = path.join(SRC_ROOT, "jsx");
const UI_ATTRS = new Set(["placeholder", "title", "label", "aria-label", "alt"]);
const phrasesHi = require("../src/i18n/locales/hi/phrases.json");
const PHRASE_LOWER_SET = new Set(Object.keys(phrasesHi).map((k) => k.toLowerCase()));

function isKnownPhrase(raw) {
  if (!isHumanText(raw)) return false;
  const c = raw.replace(/^[^\p{L}\p{N}(]+/gu, "").replace(/[\s:*?.!]+$/g, "").trim().toLowerCase();
  return PHRASE_LOWER_SET.has(c) || PHRASE_LOWER_SET.has(raw.trim().toLowerCase());
}

const PHASE_FILES = {
  phase2: [
    "Masters/QRScanner.js",
    "Masters/WoodIssueScanner.js",
    "NewReportingSystem/ReportingEntrySystem.js",
    "Supervisor/Edit_WoodIssue.js",
    "components/Dashboard",
    "pages/Login.js",
    "pages/Registration.js",
    "pages/ForgotPassword.js",
    "pages/LockScreen.js",
    "pages/Error400.js",
    "pages/Error403.js",
    "pages/Error404.js",
    "pages/Error500.js",
    "pages/Error503.js",
    "layouts/PageTitle.js",
    "layouts/Setting.js",
    "layouts/nav/NavHader.js",
  ],
  phase3: ["Reports", "NewReportingSystem/ReportingShowSystem.js"],
  phase4: [
    "Masters/AddALSlip.js",
    "Masters/ALSlip.js",
    "Masters/AddEdit_CardMaster.js",
    "Masters/PageList_CardMaster.js",
    "Masters/AddEdit_ComponentMaster.js",
    "Masters/AddMultiple_ComponentMaster.js",
    "Masters/PageList_ComponentMaster.js",
    "Masters/AddEdit_ContainerMaster.js",
    "Masters/PageList_ContainerMaster.js",
    "Masters/AddEdit_ItemMaster.js",
    "Masters/PageList_ItemMaster.js",
    "Masters/AddEdit_Transfer.js",
    "Masters/AddOtherSlip.js",
    "Masters/OtherSlips.js",
    "Masters/AddWoodIssue.js",
    "Masters/WoodIssue.js",
    "Masters/ApproveJobCards.js",
    "Masters/JobCardForm.js",
    "Masters/ManualReportEntry.js",
    "Masters/ProductionPlanningModal.js",
    "Masters/WoodJobCard.js",
    "Masters/MDFJobCard.js",
    "Masters/MetalJobCard.js",
    "Masters/OldCardMaster.js",
    "Masters/ComponentDrawing.js",
    "Masters/ComponentDrawingMDF.js",
  ],
  phase5: [
    "Masters",
    "layouts",
    "pages",
  ],
};

const SKIP_FILES = new Set([
  "BarcodeHelper.js",
  "Header.js",
  "SideBar.js",
  "Menu.js",
  "Footer.js",
  "Logout.js",
]);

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

function collectFiles(specs) {
  const out = new Set();
  for (const spec of specs) {
    const full = path.join(SRC_JSX, spec.replace(/\//g, path.sep));
    if (!fs.existsSync(full)) continue;
    const st = fs.statSync(full);
    if (st.isFile()) {
      if (!SKIP_FILES.has(path.basename(full))) out.add(full);
    } else if (st.isDirectory()) {
      const walk = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) walk(p);
          else if (/\.(js|jsx)$/i.test(e.name) && !SKIP_FILES.has(e.name)) out.add(p);
        }
      };
      walk(full);
    }
  }
  return [...out].sort();
}

function containsJSX(pathNode) {
  let found = false;
  pathNode.traverse({
    JSXElement(p) {
      found = true;
      p.stop();
    },
    JSXFragment(p) {
      found = true;
      p.stop();
    },
  });
  return found;
}

function isCapitalComponentName(name) {
  return typeof name === "string" && /^[A-Z]/.test(name);
}

function wrapFile(filePath) {
  const code = fs.readFileSync(filePath, "utf8");
  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: "module",
      plugins: ["jsx", "classProperties", "optionalChaining", "nullishCoalescingOperator", "objectRestSpread"],
    });
  } catch (e) {
    console.warn("SKIP parse error:", filePath, e.message);
    return { changed: false, edits: 0 };
  }

  const patches = []; // { start, end, text }
  let hasTrImport = false;
  let hasUseTranslationImport = false;
  let lastImportEnd = 0;

  traverse(ast, {
    ImportDeclaration(p) {
      if (p.node.end > lastImportEnd) lastImportEnd = p.node.end;
      const srcVal = p.node.source.value || "";
      if (srcVal.includes("phraseTranslator")) {
        for (const sp of p.node.specifiers) {
          if (sp.local?.name === "tr") hasTrImport = true;
        }
      }
      if (srcVal === "react-i18next") {
        for (const sp of p.node.specifiers) {
          if (sp.local?.name === "useTranslation") hasUseTranslationImport = true;
        }
      }
    },

    // Subscribe Capitalized top/module-level functional React components to language changes
    "FunctionDeclaration|FunctionExpression|ArrowFunctionExpression"(p) {
      let compName = null;
      if (p.isFunctionDeclaration() && p.node.id) {
        compName = p.node.id.name;
      } else if (p.parentPath?.isVariableDeclarator() && p.parentPath.node.id?.type === "Identifier") {
        compName = p.parentPath.node.id.name;
      }
      if (!isCapitalComponentName(compName)) return;
      // Only top-level or direct module VariableDeclarator components (avoid nested callbacks)
      const isTopLevel =
        p.parentPath?.isProgram() ||
        p.parentPath?.isExportDefaultDeclaration() ||
        (p.parentPath?.isVariableDeclarator() && p.parentPath.parentPath?.parentPath?.isProgram());
      if (!isTopLevel) return;
      if (!containsJSX(p)) return;

      // Check if useTranslation already called inside this component
      let alreadyCallsHook = false;
      p.traverse({
        CallExpression(cp) {
          if (cp.node.callee?.name === "useTranslation") {
            alreadyCallsHook = true;
            cp.stop();
          }
        },
        FunctionDeclaration(fp) { if (fp !== p) fp.skip(); },
        ArrowFunctionExpression(fp) { if (fp !== p) fp.skip(); },
      });
      if (alreadyCallsHook) return;

      if (p.node.body?.type === "BlockStatement") {
        const insertPos = p.node.body.start + 1;
        patches.push({ start: insertPos, end: insertPos, text: "\n  useTranslation();" });
      }
    },

    JSXText(p) {
      const parentTag = p.parentPath?.node?.openingElement?.name?.name;
      if (parentTag === "style" || parentTag === "script" || parentTag === "code" || parentTag === "pre") return;
      const raw = p.node.value;
      if (!isHumanText(raw)) return;
      // Avoid already-wrapped text inside {tr("...")} (JSXText wouldn't match ExpressionContainer anyway)
      patches.push({
        start: p.node.start,
        end: p.node.end,
        text: `{tr(${JSON.stringify(raw)})}`,
      });
    },

    JSXAttribute(p) {
      const attrName = p.node.name?.name;
      if (!UI_ATTRS.has(attrName)) return;
      if (p.node.value?.type !== "StringLiteral") return;
      const raw = p.node.value.value;
      if (!isHumanText(raw)) return;
      patches.push({
        start: p.node.value.start,
        end: p.node.value.end,
        text: `{tr(${JSON.stringify(raw)})}`,
      });
    },

    JSXExpressionContainer(p) {
      // Skip attributes like className={cond ? "a" : "b"} or value={...}
      if (p.parentPath?.isJSXAttribute()) return;
      if (p.node.expression?.type !== "ConditionalExpression") return;
      const cond = p.node.expression;
      for (const branch of [cond.consequent, cond.alternate]) {
        if (branch?.type === "StringLiteral" && isKnownPhrase(branch.value)) {
          patches.push({
            start: branch.start,
            end: branch.end,
            text: `tr(${JSON.stringify(branch.value)})`,
          });
        }
      }
    },

    CallExpression(p) {
      const callee = p.node.callee;
      const isToast =
        callee?.type === "MemberExpression" &&
        callee.object?.name === "toast" &&
        ["success", "error", "warning", "info"].includes(callee.property?.name);
      const isAlert = callee?.type === "Identifier" && ["alert", "confirm"].includes(callee.name);
      if ((isToast || isAlert) && p.node.arguments[0]?.type === "StringLiteral") {
        const arg0 = p.node.arguments[0];
        if (!isHumanText(arg0.value)) return;
        patches.push({
          start: arg0.start,
          end: arg0.end,
          text: `tr(${JSON.stringify(arg0.value)})`,
        });
      }
    },
  });

  if (patches.length === 0) return { changed: false, edits: 0 };

  const relToPhrase = path
    .relative(path.dirname(filePath), path.join(SRC_ROOT, "i18n", "phraseTranslator"))
    .replace(/\\/g, "/");
  const importPath = relToPhrase.startsWith(".") ? relToPhrase : `./${relToPhrase}`;

  const importLines = [];
  if (!hasUseTranslationImport && patches.some((x) => x.text.includes("useTranslation()"))) {
    importLines.push(`import { useTranslation } from "react-i18next";`);
  }
  if (!hasTrImport && patches.some((x) => x.text.includes("tr("))) {
    importLines.push(`import { tr } from "${importPath}";`);
  }
  if (importLines.length > 0) {
    patches.push({
      start: lastImportEnd,
      end: lastImportEnd,
      text: "\n" + importLines.join("\n"),
    });
  }

  // Apply patches in reverse order of start offset (preserving indices!)
  patches.sort((a, b) => b.start - a.start || b.end - a.end);
  let out = code;
  for (const pt of patches) {
    out = out.slice(0, pt.start) + pt.text + out.slice(pt.end);
  }

  fs.writeFileSync(filePath, out, "utf8");
  return { changed: true, edits: patches.length };
}

const phaseArg = process.argv.find((a) => a.startsWith("--phase="))?.split("=")[1] || "phase2";
const targetSpecs = PHASE_FILES[phaseArg];
if (!targetSpecs) {
  console.error("Unknown phase:", phaseArg);
  process.exit(1);
}

const files = collectFiles(targetSpecs);
let changedFiles = 0;
let totalEdits = 0;
for (const f of files) {
  const res = wrapFile(f);
  if (res.changed) {
    changedFiles++;
    totalEdits += res.edits;
    console.log(`  ✔ ${path.relative(SRC_JSX, f)} (${res.edits} patches)`);
  }
}
console.log(`[${phaseArg}] Processed ${files.length} files -> modified ${changedFiles} files (${totalEdits} total patches).`);
