// With the local dev server running:
// playwright-cli run-code --filename test/browser/blueprint-4k.js
async (browserPage) => {
  const page = await browserPage.context().newPage()
  try {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('http://localhost:4321/')
    await page.waitForSelector('html.bp-ready')
    await page.evaluate(() => document.querySelector('#selected-work').scrollIntoView())
    await page.setViewportSize({ width: 3840, height: 2160 })
    await page.waitForFunction(() => document.querySelector('.bp-overlay').viewBox.baseVal.width === 3840)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForFunction(() => {
      const glyph = document.querySelector('.bp-glyph').parentElement
      const baseline = document.querySelector('.bp-probe').getBoundingClientRect().top
      return scrollY === 0 && Math.abs(glyph.getScreenCTM().f - baseline) < 1
    })

    const scrollToPinEnd = (id) => page.evaluate((id) => {
      const spacer = document.getElementById(id).parentElement.getBoundingClientRect()
      window.scrollTo(0, scrollY + spacer.bottom - innerHeight)
    }, id)

    await scrollToPinEnd('about')
    await page.waitForFunction(() => {
      const note = document.querySelector('.about-origin').getBoundingClientRect()
      const track = document.querySelector('.about__track').getBoundingClientRect()
      const scan = document.querySelector('[data-scan]').getBoundingClientRect()
      return note.top >= track.top && note.right <= scan.left + 1
        && document.querySelector('[data-scan-tag]').textContent === 'render 100%'
    })

    await scrollToPinEnd('selected-work')
    await page.waitForFunction(() => {
      const stage = document.querySelector('.set__stage').getBoundingClientRect()
      const grid = document.querySelector('.set-desk__surface')
      const sheets = [...document.querySelectorAll('[data-set-sheet]')]
      return grid.offsetWidth < 2 * innerWidth && sheets.length === 4 && sheets.every((sheet) => {
        const box = sheet.getBoundingClientRect()
        return box.width > 0 && box.left >= stage.left && box.right <= stage.right
          && box.top >= stage.top && box.bottom <= stage.bottom
      })
    })
  } finally {
    await page.close()
  }
}
