async (page) => { // what the page says when the code changed after the map was written
 const errs = []; page.on('pageerror', e => errs.push(e.stack.slice(0, 240))); await page.setViewportSize({ width: 1440, height: 860 }); await page.route('**/state*', r => r.abort());
 await page.goto('http://localhost:4747/'); await page.waitForTimeout(1500); await page.click('[data-mode="map"]');
 const r = await page.evaluate(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), text = s => (document.querySelector(s) || { innerText: '' }).innerText.replace(/\s+/g, ' '), out = {}, say = (k, ok) => { out[k] = !!ok; };
  files['stories/much.yaml'] = 'name: Too much\ngiven: {owed_cents: 100}\nsteps:\n  - {say: Asks for too much, from: billing/retry, to: billing/charge-card, send: billing/saved-charge, data: {amount_cents: 500}}\n';
  const show = async fresh => { F = { ...F, fresh }; load(); place({ still: true }); side(); repaint(); await wait(200); }, red = () => [...document.querySelectorAll('.mark i.bad')].length;
  await show({}); say('a live problem is under Needs you', /Needs you.*Charges \$5/.test(text('#side'))); say('a live problem marks the map', red() > 0);
  tell('much', 0, false); await wait(1200); say('a live problem is not called fixed', /Charges \$5/.test(text('.card')) && !/may be fixed/i.test(text('.card'))); leave(); await wait(300);
  await show({ 'story/much': { state: 'recheck', why: 'the code changed', changed: ['a/b.py#pay'] }, 'billing/retry': { state: 'recheck', why: 'the code changed', changed: ['a/b.py#pay'] }, 'billing/never-overcharge': { state: 'recheck', why: 'the code changed' }, 'billing/balances': { state: 'current' } });
  say('an old problem is not under Needs you', !/Needs you/.test(text('#side'))); say('an old problem leaves no red mark', red() === 0);
  tell('much', 0, false); await wait(1200); say('an old problem says it may be fixed', /This may be fixed\. Recheck it/.test(text('.card'))); say('its step is not red', !document.querySelector('#bar .tl .bad')); leave(); await wait(300);
  inspect('billing/retry'); await wait(200); say('a part says it needs rechecking, and why', /Needs rechecking/.test(text('#insp')) && /b\.py pay/.test(text('#insp'))); say('its old problem is not shown as certain', !/See it happen/.test(text('#insp')));
  inspect('billing/balances'); await wait(200); say('a checked part says so', /Checked/.test(text('#insp')) && !/Needs rechecking/.test(text('#insp')));
  inspect('billing/charge'); await wait(200); say('a rule says it needs rechecking', /Never charge more than is owed.{0,120}Needs rechecking/.test(text('#insp')));
  S.story = 'much'; S.step = 0; inspectMessage('billing/saved-charge', M.stories.much.steps[0]); S.story = null; S.step = -1; await wait(200); say('the message does not say broken either', /Needs rechecking/.test(text('#insp')) && !/Broken here/.test(text('#insp')));
  const b = document.querySelector('[data-act="stale"]'); say('the side bar counts them', b && /3 to recheck/.test(b.innerText)); if (b) b.click(); await wait(200); say('and lists them', /Retry/.test(text('#insp')) && /Too much/.test(text('#insp')) && /Never charge more/.test(text('#insp')));
  F.fresh = { 'billing/retry': { state: 'never' } }; F.lost = 'abc1234'; side(); inspect('billing/retry'); await wait(200); say('a claim nobody checked says so', /Never checked/.test(text('#insp'))); say('the side bar counts those too', /1 never checked/.test(text('#side .foot'))); document.querySelector('[data-act="stale"]').click(); await wait(200); say('a commit that is not here is said', /abc1234/.test(text('#insp')));
  return out; });
 return { failed: Object.keys(r).filter(k => !r[k]), passed: Object.values(r).filter(Boolean).length, errs }; }
