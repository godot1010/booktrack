  // 영어 스토어용 가로 소개 영상: 폰 화면만 녹화(글은 합칠 때 옆에 붙임)
  await p.evaluate(() => window.scrollTo(0, 0));
  seg(0); await sleep(2500); await p.evaluate(() => window.scrollTo({ top: 420, behavior: 'smooth' })); await sleep(2600);
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await fill(0);
  seg(1); log.push(await hl('css:#nav-add', { scroll: false, up: true })); await sleep(900);
  await tap('css:#nav-add'); await sleep(700); await tap('text:Search by title'); await sleep(400);
  await p.locator('#f-title').pressSequentially('Pride and Prejudice', { delay: 100 }); await sleep(2000);
  log.push(await hl('css:[data-suggest="0"]', { scroll: false })); await sleep(900); await tap('css:[data-suggest="0"]'); await sleep(2200);
  await p.evaluate(() => window.scrollTo({ top: 240, behavior: 'smooth' })); await fill(1);
  seg(2); await p.evaluate(() => { location.hash = '#/book/d1'; }); await sleep(1300);
  log.push(await hl('text:Tame a line', { block: 'center', up: true })); await sleep(1100); await tap('text:Tame a line'); await sleep(900);
  await p.locator('#qq-text').click(); await p.locator('#qq-text').pressSequentially('Faraway lights are always lit by a nearby heart.', { delay: 45 }); await sleep(300);
  await p.locator('#qq-page').click(); await p.locator('#qq-page').pressSequentially('58', { delay: 150 });
  await tap('css:.qpage-row .btn'); await sleep(2600); await fill(2);
  seg(3); await tap('css:#nav-quotes'); await sleep(1300);
  log.push(await hl('css:[data-foxpick]', { scroll: true })); await sleep(1500); await tap('css:[data-foxpick]'); await sleep(3200);
  await tap('css:#fox-again'); await fill(3);
  // 길들인 문장을 친구에게 카드 한 장으로 (형 요청 2026-12-14) — 실제 보내기 창은 녹화에서 안 열리므로 단추만 가리킴
  seg(4); log.push(await hl('text:Send this line to a friend', { block: 'center' })); await sleep(1100); await tap('text:Send this line to a friend'); await sleep(1300);
  await p.locator('#qs-to').click(); await p.locator('#qs-to').pressSequentially('Mia', { delay: 160 }); await sleep(900);
  log.push(await hl('css:#qs-img', { block: 'end', up: true })); await fill(4);
  seg(5); await p.evaluate(() => { document.getElementById('modal').hidden = true; window.scrollTo(0, 0); }); await sleep(300);
  await tap('css:#nav-me'); await sleep(1200);
  await p.evaluate(() => document.querySelector('.starmap')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); await fill(5);
  seg(6); await p.evaluate(() => { location.hash = '#/home'; window.scrollTo(0, 0); }); await fill(6);
