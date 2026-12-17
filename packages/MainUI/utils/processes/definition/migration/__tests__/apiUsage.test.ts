import {
  API_USAGE_RULES,
  eslintRestrictedSyntax,
  lintModuleSource,
  stripCommentsAndStrings,
  UNSUPPORTED_ISC_RULE,
} from "@/utils/processes/definition/migration/apiUsage";

const FILE = "com.acme/acme.js";

/** The rule ids a code reports, in line order. */
const rulesOf = (code: string) => lintModuleSource(code, FILE).map((issue) => issue.rule);

describe("lintModuleSource", () => {
  it.each([
    ["list.addList(other);", "smartclient-addList"],
    ["list.addAt(item, 0);", "smartclient-addAt"],
    ["list.removeAt(0);", "smartclient-removeAt"],
    ["const copy = list.duplicate();", "smartclient-duplicate"],
    ["list.intersect(other);", "smartclient-intersect"],
    ["list.sortByProperty('name', true);", "smartclient-sortByProperty"],
    ["list.getProperty('id');", "smartclient-getProperty"],
    ["if (text.contains('x')) {}", "smartclient-contains"],
    ["const row = rows.first();", "smartclient-first"],
    ["const row = rows.last( );", "smartclient-last"],
    ["rows.find('id', id);", "smartclient-find"],
    ['rows.findIndex("id", id);', "smartclient-findIndex"],
  ])("reports %s", (code, rule) => {
    expect(rulesOf(code)).toEqual([rule]);
  });

  it.each([
    "rows.find((row) => row.id === id);",
    "rows.findIndex((row) => row.id === id);",
    "rows.first(2);",
    "rows.includes(id);",
    "total = total.add(amount);",
    "isc.confirm('Sure?'); isc.say('Done'); isc.OBMessageBar.TYPE_ERROR;",
  ])("accepts %s", (code) => {
    expect(rulesOf(code)).toEqual([]);
  });

  it("reports the isc members the New UI does not offer", () => {
    const issues = lintModuleSource("isc.ClassFactory.defineClass('X', isc.OBPopup);", FILE);
    expect(issues.map((issue) => issue.rule)).toEqual([UNSUPPORTED_ISC_RULE, UNSUPPORTED_ISC_RULE]);
  });

  it("ignores code inside comments and strings", () => {
    const code = [
      "// list.addList(other);",
      "/* rows.first() */",
      "const text = 'rows.contains(x)';",
      'const other = "isc.OBPopup";',
      "const template = `list.duplicate()`;",
    ].join("\n");
    expect(rulesOf(code)).toEqual([]);
  });

  it("reports the line, the file and how to replace it", () => {
    const [issue] = lintModuleSource("const a = 1;\n\nrows.find('id', 1);", FILE);
    expect(issue).toEqual({
      file: FILE,
      line: 3,
      rule: "smartclient-find",
      message: expect.stringContaining("array.find((item) => item.property === value)"),
    });
  });
});

describe("stripCommentsAndStrings", () => {
  it("blanks comments and string contents keeping quotes and line breaks", () => {
    expect(stripCommentsAndStrings("a('x\\'y'); // c\nb(\"z\");")).toBe("a('    ');     \nb(\" \");");
  });

  it("blanks a comment or string that never ends", () => {
    expect(stripCommentsAndStrings("a(); /* open")).toBe("a();        ");
    expect(stripCommentsAndStrings("a('open")).toBe("a('    ");
  });
});

describe("eslintRestrictedSyntax", () => {
  it("has one ESLint selector per rule, with the same message", () => {
    const entries = eslintRestrictedSyntax();
    expect(entries).toHaveLength(API_USAGE_RULES.length);
    expect(entries.map((entry) => entry.message)).toEqual(API_USAGE_RULES.map((rule) => rule.message));
  });

  it("narrows the calls that only are SmartClient with some arguments", () => {
    const selectors = eslintRestrictedSyntax().map((entry) => entry.selector);
    expect(selectors).toContain("CallExpression[callee.property.name='first'][arguments.length=0]");
    expect(selectors).toContain("CallExpression[callee.property.name='find'][arguments.0.type='Literal']");
    expect(selectors).toContain(
      "MemberExpression[object.name='isc']:not([property.name=/^(confirm|ask|warn|say|OBMessageBar|isA|addProperties|clone|shallowClone|showPrompt|clearPrompt|OBRestDataSource|OBTextItem)$/])"
    );
  });
});
