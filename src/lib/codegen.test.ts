import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { pathProblems, unknownTestIds, usedTestIds } from "@shared/codegen.ts"
import { cleanHtml, requirementsTxt, withRequirements, zipFiles } from "./codegen"

describe("requirements and file set", () => {
  it("pins the Playwright stack", () => {
    expect(requirementsTxt("playwright")).toBe("pytest>=9.2\npytest-playwright>=0.10\n")
  })

  it("adds requirements.txt once and lists folders first", () => {
    const files = withRequirements(
      [
        { path: "conftest.py", content: "c" },
        { path: "tests/test_a.py", content: "t" },
        { path: "requirements.txt", content: "from the model" },
        { path: "pages/a_page.py", content: "p" },
      ],
      "playwright",
    )
    expect(files.map((f) => f.path)).toEqual([
      "pages/a_page.py",
      "tests/test_a.py",
      "conftest.py",
      "requirements.txt",
    ])
    expect(files.at(-1)!.content).toContain("pytest-playwright")
  })

  it("zips every file under one folder", () => {
    const zip = unzipSync(
      zipFiles(
        [
          { path: "tests/test_a.py", content: "def test_a(): pass\n" },
          { path: "requirements.txt", content: "pytest\n" },
        ],
        "shop_tests",
      ),
    )
    expect(Object.keys(zip).sort()).toEqual([
      "shop_tests/requirements.txt",
      "shop_tests/tests/test_a.py",
    ])
    expect(strFromU8(zip["shop_tests/tests/test_a.py"]!)).toBe("def test_a(): pass\n")
  })
})

describe("shared code checks", () => {
  it("accepts snake_case .py paths with a test file", () => {
    expect(
      pathProblems([
        { path: "pages/cart_page.py", content: "" },
        { path: "tests/test_cart.py", content: "" },
      ]),
    ).toEqual([])
  })

  it("rejects traversal, other extensions, duplicates and a missing test file", () => {
    const problems = pathProblems([
      { path: "../evil.py", content: "" },
      { path: "README.md", content: "" },
      { path: "pages/a.py", content: "" },
      { path: "pages/a.py", content: "" },
    ])
    expect(problems).toEqual([
      'invalid path "../evil.py"',
      'invalid path "README.md"',
      'duplicate path "pages/a.py"',
      "no test_*.py file",
    ])
  })

  it("finds test ids and the ones missing from the HTML", () => {
    const code = `page.get_by_test_id("apply")\npage.get_by_test_id('code-input')\npage.get_by_test_id("apply")`
    expect(usedTestIds(code)).toEqual(["apply", "code-input"])
    expect(
      unknownTestIds([{ path: "x.py", content: code }], '<button data-testid="apply">'),
    ).toEqual(["code-input"])
  })
})

describe("cleanHtml", () => {
  it("keeps structure, labels and test ids; drops noise", () => {
    const html = `
      <!-- banner -->
      <script>track()</script><style>.a{}</style>
      <form class="f" style="color:red" onsubmit="x()" data-reactid="7" data-testid="login-form">
        <label for="email">Email</label>
        <input id="email" name="email" aria-label="Email address" data-qa="email">
        <img src="data:image/png;base64,AAAA" alt="logo">
        <svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>
        <button type="submit">Sign in</button>
      </form>`
    const out = cleanHtml(html)
    expect(out).toContain('data-testid="login-form"')
    expect(out).toContain('<label for="email">Email</label>')
    expect(out).toContain('aria-label="Email address"')
    expect(out).toContain('data-qa="email"')
    expect(out).toContain('alt="logo"')
    expect(out).toContain("<svg")
    for (const gone of [
      "track()",
      ".a{}",
      "banner",
      "style=",
      "onsubmit",
      "data-reactid",
      "base64",
      "<path",
    ]) {
      expect(out).not.toContain(gone)
    }
    expect(out.length).toBeLessThan(html.length)
  })
})
