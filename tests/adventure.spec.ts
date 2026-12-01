import { test, expect, type Page } from "@playwright/test";
import { checkpoints, questTokens } from "../src/data/portfolio";
import { QUEST_SAVE_KEY } from "../src/lib/quest-progress";
import { JumpInput } from "../src/lib/jump-input";

async function start(page: Page, mobile = false) {
  await page
    .getByRole("button", {
      name: mobile ? "Play mini game" : "Start exploring",
      exact: true,
    })
    .click();
  await expect(page.locator("canvas")).toHaveAttribute("data-grounded", "true");
}
async function travel(page: Page, name: string, mobile = false) {
  if (mobile)
    await page.getByRole("button", { name: "Checkpoints", exact: true }).tap();
  await page
    .locator(".quest-journal")
    .getByRole("button", { name, exact: true })
    .click();
  await expect(page.locator("canvas")).toHaveAttribute("data-grounded", "true");
}
async function reachX(page: Page, x: number) {
  await page.waitForFunction(
    (target) =>
      Number(document.querySelector("canvas")?.dataset.playerX) >= target,
    x,
    { polling: "raf" },
  );
}

for (const mobile of [false, true]) {
  test(`all quest tokens are reachable with ${mobile ? "multitouch" : "keyboard"} and persist through rotation and reload`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: mobile
        ? { width: 844, height: 390 }
        : { width: 1440, height: 1000 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const page = await context.newPage();
    await page.goto("/");
    await start(page, mobile);
    const canvas = page.locator("canvas");
    const cdp = await context.newCDPSession(page);
    for (const [index, token] of questTokens.entries()) {
      await travel(page, ["Welcome", "Clinzo360", "Career"][index], mobile);
      const box = await page
        .getByRole("button", { name: "right in game" })
        .boundingBox();
      const movement = mobile
        ? { id: 1, x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 }
        : null;
      if (movement)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [movement],
        });
      else await page.keyboard.down("ArrowRight");
      await reachX(page, token.platformX - 170);
      if (movement) {
        const jump = (await page
          .getByRole("button", { name: "jump in game" })
          .boundingBox())!;
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [
            movement,
            { id: 2, x: jump.x + jump.width / 2, y: jump.y + jump.height / 2 },
          ],
        });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [movement],
        });
      } else await page.keyboard.press("Space");
      await reachX(page, token.platformX);
      if (movement)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchEnd",
          touchPoints: [],
        });
      else await page.keyboard.up("ArrowRight");
      await expect(canvas).toHaveAttribute("data-tokens", String(index + 1));
      await expect(canvas).toHaveAttribute("data-grounded", "true");
      const y = Number(await canvas.getAttribute("data-player-y"));
      const floor = Number(await canvas.getAttribute("data-floor"));
      expect(y).toBeLessThan(floor - 125);
    }
    if (mobile) {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(canvas).toHaveAttribute("data-grounded", "true");
      await expect(canvas).toHaveAttribute("data-tokens", "3");
    }
    await page.screenshot({
      path: `test-results/adventure-${mobile ? "touch" : "keyboard"}.png`,
    });
    const coins = await page.locator(".coin-count").innerText();
    await page.reload();
    await start(page, mobile);
    await expect(canvas).toHaveAttribute("data-tokens", "3");
    await expect(page.locator(".coin-count")).toHaveText(coins);
    // Revisiting a token's platform must not emit another collection.
    await travel(page, "Welcome", mobile);
    if (mobile)
      await page
        .getByRole("button", { name: "Checkpoints", exact: true })
        .tap();
    await expect(
      page.locator('.token-clues li[data-collected="true"]'),
    ).toHaveCount(3);
    await context.close();
  });
}

test("discoveries persist, completion waits for the panel, and reset is explicit", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(
    ({ key, landmarks, tokens }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          landmarks,
          tokens,
          coins: [0, 1],
          lastLandmark: "experience",
        }),
      ),
    {
      key: QUEST_SAVE_KEY,
      landmarks: checkpoints.slice(0, -1).map((p) => p.id),
      tokens: questTokens.map((t) => t.id),
    },
  );
  await start(page);
  await expect(page.locator("canvas")).toHaveAttribute("data-discoveries", "5");
  await expect
    .poll(async () =>
      Number(await page.locator("canvas").getAttribute("data-player-x")),
    )
    .toBe(3605);
  await travel(page, "Contact");
  await page.keyboard.press("e");
  await expect(page.locator(".quest-dialog")).toBeVisible();
  const progress = page.locator(".quest-progress-strip");
  await expect(progress).toHaveAttribute("data-complete", "true");
  await expect(progress).toHaveAttribute("data-celebrating", "false");
  await page.getByRole("button", { name: "Close panel" }).click();
  await expect(progress).toHaveAttribute("data-celebrating", "true");
  await expect(progress).toContainText("Adventure complete!");
  await page.screenshot({ path: "test-results/adventure-complete.png" });
  await page.keyboard.press("e");
  await page.getByRole("button", { name: "Close panel" }).click();
  await expect(
    page.locator('.quest-journal > button[data-discovered="true"]'),
  ).toHaveCount(6);
  await page.reload();
  await start(page);
  await expect(progress).toHaveAttribute("data-complete", "true");
  await expect(progress).toHaveAttribute("data-celebrating", "false");
  await expect
    .poll(async () =>
      Number(await page.locator("canvas").getAttribute("data-player-x")),
    )
    .toBe(4435);
  await page
    .getByRole("button", { name: "Reset adventure", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Keep exploring", exact: true })
    .click();
  await expect(progress).toHaveAttribute("data-complete", "true");
  await page
    .getByRole("button", { name: "Reset adventure", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Reset progress", exact: true })
    .click();
  await expect(page.locator("canvas")).toHaveAttribute("data-tokens", "0");
  await expect(progress).toContainText("0/6 landmarks · 0/3 tokens");
  await expect(page.locator(".coin-count")).toHaveText("00");
  await page.reload();
  await start(page);
  await expect(page.locator("canvas")).toHaveAttribute("data-discoveries", "0");
  await expect(page.locator("canvas")).toHaveAttribute("data-player-x", "160");
});

test("invalid saves are ignored and unavailable storage still allows discoveries", async ({
  browser,
  baseURL,
}) => {
  for (const saved of [
    "{broken",
    JSON.stringify({ version: 99, landmarks: [], tokens: [], coins: [] }),
    "blocked",
  ]) {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    if (saved === "blocked")
      await page.addInitScript(() => {
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("Unavailable", "SecurityError");
          },
        });
      });
    await page.goto("/");
    if (saved !== "blocked")
      await page.evaluate(
        ({ key, saved }) => localStorage.setItem(key, saved),
        { key: QUEST_SAVE_KEY, saved },
      );
    await start(page);
    await expect(page.locator(".quest-progress-strip")).toContainText(
      "0/6 landmarks · 0/3 tokens",
    );
    await travel(page, "Welcome");
    await page.keyboard.press("e");
    await page.getByRole("button", { name: "Close panel" }).click();
    await expect(page.locator(".quest-progress-strip")).toContainText(
      "1/6 landmarks",
    );
    await context.close();
  }
});

test("jump forgiveness and buffering consume each press once", () => {
  const input = new JumpInput();
  input.update(0, true);
  input.update(30, false);
  input.press(90);
  expect(input.update(90, false)).toBe(true); // A late press after walking off an edge.
  input.press(105);
  expect(input.update(105, false)).toBe(false); // No second airborne jump.
  expect(input.update(500, true)).toBe(false); // The old press expired.
  input.press(800);
  expect(input.update(800, false)).toBe(false);
  expect(input.update(900, true)).toBe(true); // Pressed just before landing.
  expect(input.update(901, true)).toBe(false); // Stale grounded state cannot repeat it.
  input.clear();
  input.update(1000, true);
  input.press(1100);
  input.clear();
  expect(input.update(1101, true)).toBe(false); // Pause/travel/resize clear pending inputs.
});

test("reduced motion uses static completion feedback and filters duplicate saved IDs", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(
    ({ key, landmarks, tokens }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          landmarks: [...landmarks, "about", "unknown"],
          tokens: [...tokens, "forest", "unknown"],
          coins: [0, 0, 999],
          lastLandmark: "unknown",
        }),
      ),
    {
      key: QUEST_SAVE_KEY,
      landmarks: checkpoints.slice(0, -1).map((p) => p.id),
      tokens: questTokens.map((t) => t.id),
    },
  );
  await start(page);
  await expect(page.locator(".quest-progress-strip")).toContainText(
    "5/6 landmarks · 3/3 tokens",
  );
  await expect(page.locator(".coin-count")).toHaveText("01");
  await travel(page, "Contact");
  await page.keyboard.press("e");
  await page.getByRole("button", { name: "Close panel" }).click();
  const progress = page.locator(".quest-progress-strip");
  await expect(progress).toHaveAttribute("data-celebrating", "true");
  expect(
    await progress.evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
});
