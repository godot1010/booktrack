  await p.evaluate(() => window.scrollTo(0, 0));
  seg(0); await cap('Book612 사용법 ⑨<br><b>사진에서 줄 골라 넣기</b>', 'top'); await fill(0);
  seg(1); await cap('<b>사진으로</b> → 책의 쪽 찍기', 'top');
  await p.evaluate(() => document.querySelector('.now')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); await sleep(800);
  await tap('css:.now .btn'); await sleep(1000); log.push(await hl('css:#ocr-pick', { scroll: false, finger: true, up: false })); await sleep(2200); await unhl();
  { const fc = p.waitForEvent('filechooser'); await p.locator('#ocr-pick').click(); const ch = await fc; await ch.setFiles('C:/projects/booktrack/store-assets/youtube/만들기/가상의책쪽.png'); } await sleep(1200); await fill(1);
  seg(2); await cap('폰이 쪽을 읽어서<br><b>글줄마다 칸</b>을 만들어요', 'top');
  await p.evaluate(() => document.getElementById('crop')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  { const t0 = Date.now(); for (let i = 0; i < 120; i++) { const n = await p.locator('.ocr-line').count(); if (n > 2) break; await sleep(500); } log.push('줄 ' + await p.locator('.ocr-line').count() + '개 ' + Math.round((Date.now() - t0) / 1000) + 's'); }
  log.push(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('.ocr-line')].map(e => e.getAttribute('aria-label')))));
  await fill(2);
  seg(3); await cap('<b>톡</b> 누르고 <b>쭉</b> 끌어서 고르기', 'top');
  { const box = async (i) => p.locator('.ocr-line').nth(i).boundingBox();
    const idx = await p.evaluate(() => [...document.querySelectorAll('.ocr-line')].findIndex(e => /먼|곳의|불빛은|마음/.test(e.getAttribute('aria-label') || '')));
    log.push('고를 줄 ' + idx);
    const a = await box(idx), b = await box(idx + 1);
    await p.evaluate((i) => { const el = document.querySelectorAll('.ocr-line')[i]; const f = document.createElement('span'); f.className = '__finger'; f.textContent = '👆'; el.appendChild(f); }, idx);
    await sleep(1800); await unhl();
    const ax = a.x + a.width * 0.3, ay = a.y + a.height / 2, bx = b.x + b.width * 0.5, by = b.y + b.height / 2;
    await p.mouse.move(ax, ay); await p.mouse.down(); await sleep(500);
    for (let k = 1; k <= 12; k++) { await p.mouse.move(ax + (bx - ax) * k / 12, ay + (by - ay) * k / 12); await sleep(60); }
    await sleep(300); await p.mouse.up(); }
  await sleep(600); log.push('단추: ' + await p.locator('#ocr-read').innerText());
  log.push(await hl('css:#ocr-read', { scroll: true, up: true })); await fill(3);
  seg(4); await cap('<b>고른 줄 넣기</b> → 고쳐서 <b>저장</b>', 'top'); await sleep(1200); await tap('css:#ocr-read');
  await sleep(1000); log.push('칸: ' + await p.locator('#qq-text').inputValue().catch(() => ''));
  log.push(await hl('css:#qq-text', { scroll: true, finger: false })); await sleep(1400);
  { const v = await p.locator('#qq-text').inputValue(); const fixed = v.replace(/불빚/g, '불빛').replace(/커진다/g, '켜진다');
    if (fixed !== v) { await p.locator('#qq-text').fill(fixed.replace('켜진다.', '')); await sleep(300); await p.locator('#qq-text').focus(); await p.keyboard.type('켜진다.', { delay: 180 }); } }
  await sleep(500);
  log.push(await hl('css:.qpage-row .btn', { scroll: true, up: true })); await fill(4);
  seg(5); await cap('<b>즐거운 독서</b> 되세요', 'top'); await unhl(); await sleep(6000);
  await p.evaluate((NEXT) => { document.getElementById('__cap')?.remove(); const e = document.createElement('div'); e.id = '__end';
    e.innerHTML = '<div style="font-family:Jua,sans-serif;font-size:64px;color:#f6c453">B<span style="font-size:.56em;color:#fdf3dc">ook</span>612</div><div class="t">' + NEXT + '</div><div class="s">구독하고 다음 편도 보세요</div>'; document.documentElement.appendChild(e); }, NEXT);
  await sleep(5500);
