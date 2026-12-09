module.exports = {
  m_mask: async (w) => { await w.keyboard.press('3'); await w.waitForTimeout(5000); await w.keyboard.press('g'); await w.waitForTimeout(1500); },
  m_erase2: async (w) => {
    await w.keyboard.press('e'); await w.evaluate(() => { BRUSH.size = 40; BRUSH.hard = 0.9; BRUSH.op = 0.5; BRUSH.flow = 1; ovBar(curSet()); });
    const b = await w.locator('.ovlayer.sel').boundingBox(); const y = b.y + b.height * 0.8;
    await w.mouse.move(b.x + b.width * 0.1, y); await w.mouse.down();
    for (let i = 0; i <= 10; i++) await w.mouse.move(b.x + b.width * (0.1 + 0.08 * i), y);
    await w.mouse.up(); await w.waitForTimeout(800);
  },
};
