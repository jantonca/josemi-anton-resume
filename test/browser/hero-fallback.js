// With the local dev server running:
// playwright-cli run-code --filename test/browser/hero-fallback.js
async (browserPage) => {
  const page = await browserPage.context().newPage()
  try {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.route(/\/hero-motion\.ts(?:\?|$)|\/BlueprintHero\.[^/]*\.js(?:\?|$)/,
      (route) => route.abort())

    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('http://localhost:4321/', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('html.bp-motion.bp-hero-motion')
    const index = page.locator('[data-nav-toggle]')
    await index.click()
    await page.waitForSelector('html.bp-hero-motion.lenis-stopped')
    await page.waitForFunction(() => !document.documentElement.classList.contains('bp-hero-motion'))
    await index.click()
    await page.mouse.move(180, 540)
    await page.mouse.wheel(0, 500)
    await page.waitForFunction(() => scrollY > 100 && !document.querySelector('main').inert)

    await page.setViewportSize({ width: 1280, height: 800 })
    await page.reload({ waitUntil: 'domcontentloaded' })
    const pinned = '#experience.sheet--pinned'
    await page.waitForSelector(`html.bp-hero-motion.bp-pinned .pin-spacer > ${pinned}`)
    await page.waitForFunction(() => !document.documentElement.classList.contains('bp-hero-motion'))
    await page.waitForSelector(`html.bp-pinned .pin-spacer > ${pinned}`)
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.bp-layer--drawing')).display === 'none'
      && getComputedStyle(document.querySelector('[data-bp]')).visibility === 'visible')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForFunction(() => !document.documentElement.classList.contains('bp-pinned')
      && !document.querySelector('#experience').parentElement.classList.contains('pin-spacer'))
  } finally {
    await page.close()
  }
}
