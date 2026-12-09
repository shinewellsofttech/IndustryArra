const fs = require("fs");
const path = require("path");
const parser = require("../node_modules/@babel/parser");
const traverse = require("../node_modules/@babel/traverse").default;

const TARGETS = [
  "d:\\Kuljeet\\Industry\\IndustryArra\\src\\jsx\\Reports\\ContainerComparisonReport.js",
  "d:\\Kuljeet\\Industry\\IndustryArra\\src\\jsx\\Reports\\ContainerEntryReport.js",
  "d:\\Kuljeet\\Industry\\IndustryArra\\src\\jsx\\NewReportingSystem\\ReportingShowSystem.js",
  "d:\\Kuljeet\\Industry\\IndustryArra\\src\\jsx\\Reports\\MachineFlowMonitor.js",
];

const CHART_PROP_KEYS = new Set(["name", "text", "label", "title"]);
const SKIP_STR = new Set(["bar", "line", "area", "donut", "pie", "horizontal", "transparent", "dark", "light", "top", "bottom", "left", "right", "center"]);

function shouldWrapStr(s) {
  if (!s || typeof s !== "string") return false;
  const clean = s.trim();
  if (clean.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(clean)) return false;
  if (SKIP_STR.has(clean.toLowerCase())) return false;
  if (/^(#|rgb|rgba|\d)/.test(clean)) return false;
  return true;
}

for (const file of TARGETS) {
  const code = fs.readFileSync(file, "utf8");
  const ast = parser.parse(code, {
    sourceType: "module",
    plugins: ["jsx", "classProperties", "optionalChaining", "nullishCoalescingOperator", "objectRestSpread"],
  });

  const patches = [];
  let hookReplaced = false;

  traverse(ast, {
    ExpressionStatement(p) {
      if (
        !hookReplaced &&
        p.node.expression?.type === "CallExpression" &&
        p.node.expression.callee?.name === "useTranslation"
      ) {
        // Check we are in top-level exported component function
        const fnParent = p.getFunctionParent();
        let compName = fnParent?.node?.id?.name || fnParent?.parentPath?.node?.id?.name || "";
        if (["ContainerComparisonReport", "ContainerEntryReport", "ReportingShowSystem", "MachineFlowMonitor"].includes(compName)) {
          patches.push({
            start: p.node.start,
            end: p.node.end,
            text: `const { i18n: _i18nLang } = useTranslation(); const _uiLang = _i18nLang.language;`,
          });
          hookReplaced = true;
        }
      }
    },

    CallExpression(p) {
      if (p.node.callee?.name !== "useMemo" || p.node.arguments.length < 2) return;
      const fnArg = p.node.arguments[0];
      const depsArg = p.node.arguments[1];
      if (depsArg?.type !== "ArrayExpression") return;

      // Only touch useMemo blocks in main component (where _uiLang is in scope)
      const fnParent = p.getFunctionParent();
      let compName = fnParent?.node?.id?.name || fnParent?.parentPath?.node?.id?.name || "";
      if (!["ContainerComparisonReport", "ContainerEntryReport", "ReportingShowSystem", "MachineFlowMonitor"].includes(compName)) return;

      let looksLikeChartOrLabels = false;
      p.traverse({
        ObjectProperty(op) {
          const kName = op.node.key?.name || op.node.key?.value;
          if (["xaxis", "yaxis", "plotOptions", "dataLabels", "chart", "legend"].includes(kName)) {
            looksLikeChartOrLabels = true;
          }
          if (looksLikeChartOrLabels && CHART_PROP_KEYS.has(kName) && op.node.value?.type === "StringLiteral") {
            if (shouldWrapStr(op.node.value.value)) {
              patches.push({
                start: op.node.value.start,
                end: op.node.value.end,
                text: `tr(${JSON.stringify(op.node.value.value)})`,
              });
            }
          }
        },
      });

      if (looksLikeChartOrLabels) {
        const hasDep = depsArg.elements.some((el) => el?.type === "Identifier" && el.name === "_uiLang");
        if (!hasDep) {
          const insertPos = depsArg.end - 1;
          const prefix = depsArg.elements.length > 0 ? ", " : "";
          patches.push({ start: insertPos, end: insertPos, text: `${prefix}_uiLang` });
        }
      }
    },
  });

  if (patches.length > 0) {
    patches.sort((a, b) => b.start - a.start || b.end - a.end);
    let out = code;
    for (const pt of patches) {
      out = out.slice(0, pt.start) + pt.text + out.slice(pt.end);
    }
    fs.writeFileSync(file, out, "utf8");
    console.log(`✔ ${path.basename(file)}: ${patches.length} chart/memo patches`);
  }
}
