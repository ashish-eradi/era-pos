import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

export async function checkLongBill(url, evaluate) {
  const socket = new WebSocket(url);
  await once(socket, 'open');
  let id = 0;
  async function command(method, params) {
    const reply = once(socket, 'message', {signal: AbortSignal.timeout(5000)});
    socket.send(JSON.stringify({id: ++id, method, params}));
    const message = JSON.parse((await reply)[0].data);
    assert.ok(!message.error, JSON.stringify(message.error));
    return message.result;
  }
  const run = expression => evaluate(url, expression);
  async function key(key, code) {
    for (const type of ['keyDown', 'keyUp'])
      await command('Input.dispatchKeyEvent', {type, key, windowsVirtualKeyCode: code, ...(key === 'Enter' && type === 'keyDown' && {text: '\r'})});
  }
  const scan = "document.querySelector('.search-bar-box input')";
  const rows = "document.querySelectorAll('.scan-bill tbody tr')";
  async function check(expression) {
    for (let i = 0; i < 30; i++) {
      if (await run(expression)) return;
      await delay(50);
    }
    assert.fail(expression + '\n' + await run("JSON.stringify({focus:document.activeElement.outerHTML.slice(0,250),text:document.body.innerText.slice(0,1800)})"));
  }
  async function enter(text) {
    await command('Input.insertText', {text});
    await key('Enter', 13);
  }
  async function verify(line, count, units) {
    await check(rows + '.length === ' + count);
    await check("document.querySelector('.bill-breakdown dd:last-of-type')?.checkVisibility() && document.querySelector('.bill-breakdown dl > div:last-child dd').textContent === document.querySelector('.total strong').textContent");
    await check("document.querySelector('tr[data-latest=true] td:nth-child(2)')?.textContent === 'OAT-" + line + "'");
    await check("document.querySelector('.total strong').textContent === '₹" + (units * 10).toFixed(2) + "'");
  }
  async function barcode(index, count = index, units = index) {
    await enter(String(8900000000000 + index));
    await verify(index, count, units);
    await check('document.activeElement === ' + scan);
  }
  try {
    const viewport = height => command('Emulation.setDeviceMetricsOverride', {width: 1366, height, deviceScaleFactor: 1, mobile: false});
    await viewport(768);
    async function checkLayout() {
      await check(`(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const bill = rect('.bill-paper'), header = rect('.scan-bill th'), pane = rect('.bill-scroll');
        const action = document.querySelector('#collect-bill fieldset > button:last-child');
        return document.documentElement.scrollWidth <= innerWidth && rect('.search-bar-box input').top >= 0
          && Math.abs(header.top - pane.top) <= 2 && bill.width >= rect('.sell-grid').width - 2
          && rect('.basket').bottom <= innerHeight && (!action || action.getBoundingClientRect().bottom <= innerHeight);
      })()`);
    }
    await check("document.querySelectorAll('.scan-bill th').length === 7 && !!document.querySelector('.bill-empty')");
    await checkLayout();
    await key('F5', 116);
    for (let i = 1; i <= 20; i++) await barcode(i);
    async function method(name) {
      await run(`[...document.querySelectorAll('.payment-methods button')].find(button => button.textContent === '${name}').click()`);
    }
    await method('Khata');
    await check("document.querySelector('.bill-customer').open && [...document.querySelectorAll('#collect-bill button')].some(b => b.textContent.includes('to Khata') && b.disabled)");
    await method('Card');
    await check("document.querySelector('[name=cardReference]').validity.valueMissing");
    await method('UPI');
    await check("document.querySelector('#collect-bill').textContent.includes('Start UPI payment')");
    await method('Cash');
    await check("document.querySelector('[name=tendered]').validity.valueMissing");
    await key('F5', 116);
    await run("document.querySelector('.bill-scroll').scrollTop = document.querySelector('.bill-scroll').scrollHeight");
    await check("document.querySelector('tr[data-latest=true]').getBoundingClientRect().bottom <= innerHeight");
    await check("document.querySelector('.basket').getBoundingClientRect().bottom <= innerHeight");
    mkdirSync('.npm-cache/cashier-review', {recursive: true});
    const shot = await command('Page.captureScreenshot', {format: 'png'});
    writeFileSync('.npm-cache/cashier-review/scan-checkout-20.png', Buffer.from(shot.data, 'base64'));
    await checkLayout();
    await run("[...document.querySelectorAll('button')].find(b => b.textContent.includes('Dark mode')).click()");
    await check("document.documentElement.dataset.theme === 'dark'");
    await checkLayout();
    const darkShot = await command('Page.captureScreenshot', {format: 'png'});
    writeFileSync('.npm-cache/cashier-review/scan-checkout-dark.png', Buffer.from(darkShot.data, 'base64'));
    await run("[...document.querySelectorAll('button')].find(b => b.textContent.includes('Dark mode')).click()");
    await key('F5', 116);
    await barcode(1, 20, 21);
    await check(rows + "[0].querySelector('input[type=number]').value === '2'");
    await enter('unknown-item');
    await verify(1, 20, 21);
    await check("document.querySelector('.scan-error').textContent.includes('Unknown')");
    await enter('8900000001023');
    await verify(1, 20, 21);
    await check("document.querySelector('.scan-error').textContent.includes('Multiple variants')");
    await enter('OAT-21');
    await verify(21, 21, 22);
    await check("!!document.querySelector('.basket-head .search-bar-box') && !!document.querySelector('.counter-tabs .browse-toggle')");
    await check("document.querySelector('.browse-toggle').getBoundingClientRect().right <= document.querySelector('.bill-paper').getBoundingClientRect().left");
    await run("document.querySelector('.counter-tabs .browse-toggle').click()");
    await check("document.querySelectorAll('.lookup-result').length === 20");
    await run("const pack = [...document.querySelectorAll('.lookup-filters label')].find(label => label.textContent.startsWith('Pack size')).querySelector('select'); pack.value = '220 g'; pack.dispatchEvent(new Event('change', {bubbles:true}))");
    await check("document.querySelectorAll('.lookup-result').length === 1");
    await run("document.querySelector('.lookup-dialog input').focus()");
    await key('ArrowDown', 40);
    await key('Enter', 13);
    await verify(22, 22, 23);
    await check("document.activeElement === document.querySelector('.lookup-dialog input')");
    await key('F5', 116);
    await check('document.activeElement === ' + scan);
    for (let i = 23; i <= 50; i++) await barcode(i, i, i + 1);
    await check("document.querySelector('.bill-scroll').scrollTop > 0 && document.querySelector('.total').getBoundingClientRect().top >= 0");
    await checkLayout();
    await run("document.querySelector('input[name=tendered]').focus()");
    await command('Input.insertText', {text: '600'});
    await check("document.activeElement.name === 'tendered' && document.querySelector('.basket').textContent.includes('Change ₹90.00')");
    await key('F9', 120);
    await check("document.querySelector('.checkout-toast')?.textContent.includes('Sale saved. Change ₹90.00')");
    await check("!!document.querySelector('.bill-empty') && document.activeElement === " + scan);
    await check("!Object.keys(localStorage).some(key => key.startsWith('pending-receipt-print:'))");
    console.log('1,025 SKUs, 50 bill lines, ₹510 total, ₹600 received, ₹90 change; 20-line preview captured.');
  } finally { socket.close(); }
}
