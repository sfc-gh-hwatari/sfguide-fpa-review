// Settings for the checks and screenshots in this folder. Everything pack-specific is here:
// smoke.mjs, deeplink.mjs and capture-screenshots.mjs only read this file.
// 予実レビュー has one route per screen; the left rail (aside nav) links to all seven.

export default {
  repo: "sfguide-fpa-review",
  port: 4413, // node serve-pages.mjs ../docs <repo> <port>

  // Text on screen once the sample has booted (the sample banner).
  ready: "サンプル版（ブラウザ内で動作）",

  // No sign-in in this pack.

  // Opens a screen the way a person would: by its label in the left rail.
  async open(page, label) {
    const link = page.locator("aside nav a", { hasText: label }).first();
    if (!(await link.count())) return false;
    await link.click();
    await page.waitForTimeout(400);
    return true;
  },

  main: "main",
  minChars: 200,
  errorText: /エラーが発生|失敗しました|Failed to|表示できませんでした|読み込めませんでした|Internal Server Error|Not Found|Cannot read|undefined|NaN|Invalid Date|用意していません/,

  // smoke.mjs: every screen.
  users: [
    { id: "fpa", screens: ["サマリ", "差異ブリッジ", "科目×部門", "科目の詳細", "着地見込み", "部門の見込み", "月次レポート"] },
  ],

  // deeplink.mjs: screens opened by URL (relative to try/) and a text each must show.
  deeplinks: [
    ["bridge/", "差異ブリッジ"],
    ["accounts/7400/", "科目の詳細：物流費"],
    ["accounts/4000/", "製品カテゴリ別の売上"],
    ["forecast/", "通期の営業利益（着地）"],
    ["submissions/", "提出済み（承認待ち）"],
    ["report/", "元にした数字"],
  ],

  // capture-screenshots.mjs: docs/images/<name>.jpg at 1440x900.
  shots: [
    { name: "summary" },
    {
      name: "bridge", open: "差異ブリッジ",
      async run(page) {
        await page.getByRole("button", { name: "原価率", exact: true }).click();
        await page.getByText("原価率の内訳").waitFor({ timeout: 20000 });
      },
    },
    { name: "matrix", open: "科目×部門" },
    {
      name: "account", open: "科目の詳細",
      async run(page) {
        await page.locator("main").getByRole("link", { name: "売上高", exact: true }).click();
        await page.getByText("製品カテゴリ別の売上").waitFor({ timeout: 20000 });
        await page.getByText("【サンプル】").first().waitFor({ timeout: 20000 });
        await page.getByText("内訳：製品カテゴリ別の売上").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 380);
      },
    },
    {
      name: "account-logistics", open: "科目の詳細",
      async run(page) {
        await page.locator("main").getByRole("link", { name: "物流費", exact: true }).click();
        await page.getByText("内訳：委託先別").waitFor({ timeout: 20000 });
        await page.getByRole("button", { name: "作り直す" }).click();
        await page.getByText("コメントを作っています").first().waitFor({ state: "hidden", timeout: 20000 });
        await page.getByText("【サンプル】").first().waitFor({ timeout: 20000 });
        await page.waitForTimeout(600);
        await page.getByText("内訳：委託先別").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 300);
      },
    },
    { name: "forecast", open: "着地見込み" },
    {
      name: "submissions", open: "部門の見込み",
      async run(page) {
        await page.getByRole("button", { name: "承認する" }).click();
        await page.getByText("承認しました。").waitFor({ timeout: 20000 });
        await page.evaluate(() => window.scrollTo(0, 110));
        await page.waitForTimeout(400);
      },
    },
    {
      name: "dept-form", open: "部門の見込み",
      async run(page) {
        await page.getByRole("radio", { name: "部門長" }).click();
        await page.getByText("見込みを入力する（部門長）").waitFor({ timeout: 20000 });
        await page.getByText("見込みを入力する（部門長）").scrollIntoViewIfNeeded();
        await page.mouse.wheel(0, 200);
      },
    },
    {
      name: "report", open: "月次レポート",
      async run(page) {
        await page.getByText("【サンプル】").first().waitFor({ timeout: 20000 });
      },
    },
  ],
};
