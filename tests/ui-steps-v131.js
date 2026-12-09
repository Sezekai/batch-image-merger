const fs = require('fs'); const path = require('path');
module.exports = {
  a_merge: async (w) => { await w.keyboard.press('1'); await w.waitForTimeout(3000); },
  b_overlay: async (w) => { await w.keyboard.press('3'); await w.waitForTimeout(30000); },
  c_erase: async (w) => {
    await w.keyboard.press('e'); await w.waitForTimeout(300);
    await w.evaluate(() => { BRUSH.size = 60; BRUSH.hard = 0.4; BRUSH.op = 1; BRUSH.flow = 0.7; ovBar(curSet()); });
    const b = await w.locator('.ovlayer.sel').boundingBox();
    const y = b.y + b.height * 0.5;
    await w.mouse.move(b.x + b.width * 0.15, y); await w.mouse.down();
    for (let i = 0; i <= 20; i++) await w.mouse.move(b.x + b.width * (0.15 + 0.7 * i / 20), y + Math.sin(i / 3) * 30);
    await w.mouse.up(); await w.waitForTimeout(800);
  },
  d_area: async (w) => {
    await w.keyboard.press('x'); await w.waitForTimeout(300);
    await w.evaluate(() => { AREA.soft = 30; AREA.op = 1; ovBar(curSet()); });
    const b = await w.locator('.ovlayer.sel').boundingBox();
    const pts = [[0.1, 0.1], [0.4, 0.12], [0.35, 0.35], [0.12, 0.3]].map(([x, y]) => [b.x + b.width * x, b.y + b.height * y]);
    await w.mouse.move(...pts[0]); await w.mouse.down(); for (const p of pts.slice(1)) await w.mouse.move(...p, { steps: 8 }); await w.mouse.up();
    await w.waitForTimeout(800);
  },
  e_exact: async (w) => { await w.click('#exactBtn3'); await w.waitForTimeout(6000); },
  f_leaveout: async (w) => { await w.keyboard.press('Escape'); await w.waitForTimeout(300); await w.locator('.lrow [data-inc]').last().uncheck(); await w.waitForTimeout(1500); },
  g_export: async (w) => { await w.keyboard.press('Control+e'); await w.waitForTimeout(8000); },
  h_rescan: async (w) => { await w.evaluate(() => rescanAll()); await w.waitForTimeout(3000); },
  i_watch: async (w) => {
    await w.keyboard.press('1'); await w.waitForTimeout(500);
    await w.evaluate(() => addFolders(['/home/claude/parent'])); await w.waitForTimeout(3000);
    const A = '/home/claude/samples/Set A'; const f = fs.readdirSync(A).find((x) => /\.(jpe?g|png)$/i.test(x) && !/^Set A/.test(x));
    fs.copyFileSync(path.join(A, f), path.join(A, 'zz new picture' + path.extname(f)));
    fs.mkdirSync('/home/claude/parent/Three', { recursive: true });
    for (const n of ['p0.jpg', 'p1.jpg']) fs.copyFileSync('/home/claude/parent/One/' + n, '/home/claude/parent/Three/' + n);
    await w.waitForTimeout(6000);
  },
  j_autoremove: async (w) => {
    fs.renameSync('/home/claude/parent/Two/p1.jpg', '/home/claude/p1-moved.jpg');
    fs.renameSync('/home/claude/parent/Two/p2.jpg', '/home/claude/p2-moved.jpg');
    await w.waitForTimeout(6000);
  },
  k_exported_tab: async (w) => { await w.click('[data-sf="done"]'); await w.waitForTimeout(800); },
};
