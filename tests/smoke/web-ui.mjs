import { checkBarcodeLabels } from './barcode-labels.mjs';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'node:http';
import { readFile, readdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

async function main() {
  const profile = await mkdtemp(join(tmpdir(),'era-web-ui-'));
  app.setPath('userData',profile);
  for (const file of await readdir('apps/web/dist/assets')) {
    if (file.endsWith('.js')) assert.doesNotMatch(await readFile(join('apps/web/dist/assets',file),'utf8'),/platform\/support\/queue|platform\/trials|platform\/billing/);
  }
  const transfers = [];
  const codes = {TEA:'茶-' + '0123456789'.repeat(6),COFFEE:'0012345678905'};
  let policy={cap:{kind:'flat',value:0},offers:[]};
  const purchaseOrders = [];
  let cardAdjustmentReference;
  const customers = new Map();
  const khata={country:'IN',limitMinor:'5000',balanceMinor:'1500',entries:[]};
  const modifiers = new Map();
  let approvedDiscount;
  let addedItem, quickDelivery;
  const prices = new Map();
  const photos = new Map();
  let duties = ['admin','support'];
  let challenge, authorizationCode, staffToken;
  let expiredStore = false;
  const serve = dist => createServer(async (req,res) => {
    const path = new URL(req.url,'http://localhost').pathname;
    if (path.startsWith('/v1/')) {
      const json = (data,status=200) => { res.writeHead(status,{'content-type':'application/json'}); res.end(JSON.stringify(data)); };
      if (path === '/v1/platform/login') {
        if (req.method === 'GET') {
          const domain = 'http://127.0.0.1:'+admin.address().port;
          return json({domain,clientId:'browser',redirectUri:domain+'/'});
        }
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const input = JSON.parse(raw);
        assert.equal(input.code,authorizationCode);
        assert.equal(createHash('sha256').update(input.verifier).digest('base64url'),challenge);
        authorizationCode = undefined;
        staffToken = randomUUID();
        return json({token:staffToken});
      }
      if (path.startsWith('/v1/platform/') || path.endsWith('/heartbeat-status')) {
        if (!staffToken || req.headers.authorization !== 'Bearer '+staffToken) return json({message:'Expired'},401);
        if (path.endsWith('/sign-out')) { staffToken=undefined; return json({signedOut:true}); }
        if (path.endsWith('/identity')) return json({roles:duties});
        if (path.endsWith('/billing')) return json({roles:duties,role:duties.includes('admin')?'admin':'finance',accounts:[]});
        if (path.endsWith('/queue')) return json({operatorId:'test',tickets:[],stale:[]});
        return json([]);
      }
      if (path.endsWith('store-login/email')) return json({sent:true});
      if (path.endsWith('store-login/verify')) return json({selection:'pick',stores:[{id:'demo',name:'Test shop',role:'owner'}]});
      if (path.endsWith('store-login/select')) return json({merchantId:'demo',role:'owner',token:'returning'});
      if (expiredStore && req.headers.authorization==='Bearer returning') return json({message:'Expired'},401);
      if (path.endsWith('/catalog/items/create') && req.method === 'POST') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        addedItem = JSON.parse(Buffer.concat(chunks));
        res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({ sku: addedItem.sku })); return;
      }
      if (path.endsWith('/inventory/TEA/movements')) {
        res.setHeader('Content-Type','application/json');
        res.end(JSON.stringify({ movements: [{ id: '1', kind: 'delivery', quantity: 3, createdAt: '2026-12-01T10:00:00Z' }], next: null }));
        return;
      }
      if (path.endsWith('/discount-policy')) {
        if(req.method==='POST') {
          const chunks=[];
          for await(const chunk of req) chunks.push(chunk);
          policy=JSON.parse(Buffer.concat(chunks));
        }
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify(policy));return;
      }
      if (path.endsWith('/West/transfers') && req.method==='POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        const dispatch=JSON.parse(Buffer.concat(chunks));
        assert.deepEqual(dispatch,{reference:'TX-1',destination:'Central',lines:[{sku:'TEA',quantity:3}]});
        transfers.push({...dispatch,id:'transfer-1',origin:'West',status:'in_transit',lines:[{sku:'TEA',product:'Tea',quantity:3,received:0}],receipts:[]});
        res.setHeader('Content-Type','application/json'); res.end('{"duplicate":false}'); return;
      }
      if (path.endsWith('/Central/transfers/transfer-1/receive') && req.method==='POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        const receipt=JSON.parse(Buffer.concat(chunks));
        assert.deepEqual(receipt,{reference:'ARR-1',lines:[{sku:'TEA',quantity:3}]});
        transfers[0].status='received'; transfers[0].lines[0].received=3;
        res.setHeader('Content-Type','application/json'); res.end('{"duplicate":false}'); return;
      }
      if (path.endsWith('/purchase-orders') && req.method==='POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        const order=JSON.parse(Buffer.concat(chunks));
        assert.deepEqual(order.lines,[{sku:'TEA',quantity:5,unitCostMinor:200}]);
        purchaseOrders.push({...order,id:'po-1',created_at:new Date().toISOString(),status:'open',currency:'INR',
          lines:order.lines.map(line=>({...line,product:'Tea',received:0}))});
        res.setHeader('Content-Type','application/json'); res.end('{"id":"po-1","duplicate":false}'); return;
      }
      if (path.endsWith('/inventory/delivery') && req.method==='POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        const delivery=JSON.parse(Buffer.concat(chunks));
        if (!delivery.purchaseOrderId) {
          quickDelivery = delivery;
          res.setHeader('Content-Type','application/json'); res.end('{"duplicate":false}'); return;
        }
        assert.equal(delivery.purchaseOrderId,'po-1');
        assert.deepEqual(delivery.lines,[{sku:'TEA',quantity:2}]);
        purchaseOrders[0].status='partial'; purchaseOrders[0].lines[0].received=2;
        res.setHeader('Content-Type','application/json'); res.end('{"duplicate":false}'); return;
      }
      if (path.endsWith('/returns/remote-return/approve') && req.method==='POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        const body=JSON.parse(Buffer.concat(chunks));
        assert.deepEqual(body,{cardAdjustmentReference:'REF-59'}); cardAdjustmentReference=body.cardAdjustmentReference;
        res.setHeader('Content-Type','application/json');res.end('{"status":"complete"}');return;
      }
      if (path.endsWith('/C-1/khata') && req.method === 'POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        const payment=JSON.parse(Buffer.concat(chunks));
        assert.deepEqual(payment,{kind:'payment',amountMinor:1000,note:'BANK-17'});
        khata.balanceMinor='500';
        khata.entries.push({kind:'payment',reference:payment.note,note:payment.note,amountMinor:'-1000',balanceMinor:'500',recordedAt:new Date().toISOString()});
        res.setHeader('Content-Type','application/json');res.end('{"code":"C-1"}');return;
      }
      if (path.endsWith('/customers') && req.method === 'POST') {
        const body = [];
        for await (const chunk of req) body.push(chunk);
        const customer = JSON.parse(Buffer.concat(body));
        customers.set(customer.code,customer);
        res.setHeader('Content-Type','application/json'); res.end(JSON.stringify({code:customer.code})); return;
      }
      if (path.endsWith('/cash-discount') && req.method === 'POST') {
        const chunks=[];
        for await (const chunk of req) chunks.push(chunk);
        approvedDiscount=JSON.parse(Buffer.concat(chunks));
        res.setHeader('Content-Type','application/json'); res.end('{"approval":"approved-test"}'); return;
      }
      if (path.endsWith('/catalog/items') && req.method === 'POST') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const item = JSON.parse(Buffer.concat(chunks));
        photos.set(item.sku,item.photo);
        prices.set(item.sku,item.priceMinor);
        modifiers.set(item.sku,item.modifiers);
        res.setHeader('Content-Type','application/json'); res.end('{"updated":true}'); return;
      }
      const result = path.endsWith('invitations/accept') ? {merchantId:'demo',role:'owner',token:'test'} :
        path.endsWith('/branches') ? ['Central','West'].map(id=>({id,name:id,timezone:'UTC',currency:id==='Central'?'USD':'INR',catalogDefaults:[]})) :
        path.endsWith('/onboarding-registers') ? [{id:'test-till',branchId:'West',name:'Till A',status:'active'}] :
        path.endsWith('/inventory') ? {items:[{sku:'TEA',product:'Tea',onHand:5,damaged:0,threshold:null}],documents:[],orders:purchaseOrders,
          stores:['Central','West'].filter(id=>!path.includes('/'+id+'/')).map(id=>({id,name:id})),transfers:transfers.map(t=>({...t,incoming:path.includes('/Central/')}))} :
        path.endsWith('/returns') ? [{id:'remote-return',saleId:'origin-sale',registerId:'A',requestedAt:'2026-11-24T10:00:00Z',
          status:cardAdjustmentReference?'complete':'requested',currency:'INR',reason:'Damaged',tender:'card',cardReference:'SLIP-59',cardAdjustmentReference,differenceMinor:-500,lines:[{sku:'TEA',product:'Tea',quantity:1,disposition:'damaged'}],
          crossStore:{soldAt:'West',returnedAt:'Central',saleBranchId:'West',returnBranchId:'Central'}}] :
        path.endsWith('/customers') ? [...customers.values()] : path.endsWith('/C-1/khata') ? khata :
        path.endsWith('/C-1/purchases') ? [{id:'linked-sale',register:'A',occurredAt:'2026-11-24T10:00:00Z',currency:'INR',totalMinor:500,lines:[{sku:'TEA',product:'Tea',quantity:1}]}] :
        path.endsWith('/dashboard') ? {currency:path.includes('/Central/')?'USD':'INR',returns:0,products:[],categories:[],buckets:[],
          registers:[{id:'A',name:'Till A',provisional:false}]} :
        path.endsWith('/catalog/items') ? ['TEA','COFFEE'].map(sku=>({sku,product:sku,barcode:codes[sku],currency:path.includes('/Central/')?'USD':'INR',priceMinor:prices.get(sku) ?? 4995,modifiers:modifiers.get(sku),photo:photos.get(sku)})) :
        path.endsWith('/gstr1') ? {branch:'West',month:'2026-11',sales:[],notes:[]} :
        path.endsWith('/daily-close') ? {currency:'INR',grossMinor:'12500',netMinor:'12500',date:'2026-11-24',
          provisional:false,sales:[{id:'receipt-1',register_id:'A',receipt:{currency:'INR',totalMinor:12500,
            discountMinor:0,lines:[{sku:'T',quantity:1,unitMinor:12500}]}}],
          registers:[{id:'A',name:'Till A',provisional:false}],returns:[],shifts:[],settlements:[],providerRefunds:[]} : [];
      res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(result)); return;
    }
    if (path === '/oauth2/authorize') {
      const query = new URL(req.url,'http://localhost').searchParams;
      challenge = query.get('code_challenge');
      authorizationCode = randomUUID();
      res.writeHead(302,{location:'/?code='+authorizationCode+'&state='+query.get('state')}).end();
      return;
    }
    if (path !== '/' && !/^\/assets\/[\w.-]+$/.test(path)) { res.writeHead(404).end(); return; }
    const file = path === '/' ? '/index.html' : path;
    try {
      res.setHeader('Content-Type',file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html');
      res.end(await readFile(join(dist,file)));
    } catch { res.writeHead(404).end(); }
  });
  const server = serve('apps/web/dist');
  const admin = serve('apps/admin/dist');
  app.on('window-all-closed',()=>{});
  await app.whenReady();
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  admin.listen(0,'127.0.0.1');
  await once(admin,'listening');
  const win = new BrowserWindow({show:false,width:1280,height:800});
  const run = async expression => {
    try { return await win.webContents.executeJavaScript(expression); }
    catch { throw new Error('Renderer evaluation failed: '+expression); }
  };
  async function waitFor(expression) {
    for (let i=0;i<80;i++) {
      if (await run(expression)) return;
      await delay(50);
    }
    throw new Error('Missing expected UI: '+expression);
  }
  try {
    await win.loadURL(`http://127.0.0.1:${server.address().port}`);
    if (process.env.ERA_UI_CAPTURE) {
      await writeFile(process.env.ERA_UI_CAPTURE,(await win.webContents.capturePage()).toPNG());
    }
    await waitFor("document.querySelector('.entry-nav [aria-current=page]')?.textContent==='Sign in'");
    await run("[...document.querySelectorAll('.entry-nav button')].find(b=>b.textContent==='New store').click()");
    await waitFor("document.querySelector('.entry-nav [aria-current=page]')?.textContent==='New store' && document.body.innerText.includes('Send email verification')");
    await run("[...document.querySelectorAll('.entry-nav button')].find(b=>b.textContent==='Invitation').click()");
    await waitFor("!!document.querySelector('input[name=code][type=password]')");
    await run(`const code = document.querySelector('input[name=code][type=password]'); code.value='test'; code.form.requestSubmit()`);
    await waitFor("document.body.innerText.includes('Till A')");
    await win.loadURL(`http://127.0.0.1:${server.address().port}`);
    await waitFor("document.body.innerText.includes('Till A') && document.querySelector('canvas')");
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Catalog').click()");
    await waitFor("document.querySelector('input[name=price]')?.labels[0].textContent.includes('USD')");
    await run("const usdPrice=document.querySelector('input[name=price]'); usdPrice.value='6.07'; usdPrice.form.requestSubmit()");
    await waitFor("document.querySelector('input[name=price]')?.defaultValue==='6.07'");
    assert.equal(prices.get('COFFEE'),607);
    await run("[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Add item').click()");
    await run(`const add = document.querySelector('[role=dialog] form');
      for (const [key,value] of Object.entries({sku:'T-1', product:'Tea leaves', barcode:'000123', price:'12.50',unit:'kg',category:'Tea',hsn:'0902',openingStock:'1.5'}))
        add.elements[key].value = value;
      add.querySelector('[type=checkbox]').click();`);
    await run("document.querySelector('[role=dialog] form').requestSubmit()");
    await waitFor("!document.querySelector('[role=dialog]')");
    assert.deepEqual(addedItem, { sku:'T-1', product:'Tea leaves', barcode:'000123', priceMinor:1250, unit:'kg',
      allowDecimal:true, category:'Tea', hsn:'0902', openingStock:1.5 });
    prices.clear();
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Discounts').click()");
    await waitFor("document.body.innerText.includes('Add promotion')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Add promotion').click()");
    await run(`const offerForm=[...document.forms].find(f=>f.textContent.includes('Coupon code'));
      const input=offerForm.querySelector('input[maxlength="32"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'PILOT');
      input.dispatchEvent(new Event('input',{bubbles:true}));`);
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Save discount policy').click()");
    await waitFor("document.body.innerText.includes('Download the catalog on each counter')");
    assert.equal(policy.offers[0].code,'PILOT');
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Overview').click()");
    await run("const branch=document.querySelector('.desk select');branch.value='West';branch.dispatchEvent(new Event('change',{bubbles:true}))");
    await waitFor("document.querySelector('.desk select').value === 'West'");
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Team and registers').click()");
    await waitFor("document.querySelector('input[name=amount]')?.labels[0].textContent.includes('INR')");
    await run("const amount=document.querySelector('input[name=amount]'); amount.form.elements.operationId.value='f65aa990-a207-4a74-992d-deb390dd8882'; amount.value='50'; amount.form.requestSubmit()");
    await waitFor("document.body.innerText.includes('approved-test')");
    assert.equal(approvedDiscount.amount,5000);
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Overview').click()");
    await waitFor("!!document.querySelector('.sales-metric')");
    await run("document.querySelector('.sales-metric').click()");
    await waitFor("document.body.innerText.includes('receipt-1')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Tally accounting export').click()");
    const tallyDownload = new Promise(resolve=>win.webContents.session.once('will-download',(event,item)=>{
      event.preventDefault();resolve(item.getFilename());
    }));
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Download Tally XML').click()");
    assert.equal(await Promise.race([tallyDownload,delay(5000,'timeout')]),'era-tally-West-2026-11-24.xml');
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='GSTR-1 and HSN exports').click()");
    await waitFor("document.body.innerText.includes('0 completed returns')");
    const gstDownload = new Promise(resolve=>win.webContents.session.once('will-download',(event,item)=>{
      event.preventDefault();resolve(item.getFilename());
    }));
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Download all sheets as JSON').click()");
    assert.equal(await Promise.race([gstDownload,delay(5000,'timeout')]),`gstr1-West-${await run("document.querySelector('input[type=month]').value")}.json`);
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Catalog').click()");
    await waitFor("document.querySelectorAll('.desk tbody tr').length===2");
    await checkBarcodeLabels(run,waitFor,codes);
    await run(`const search = document.querySelector('input[type=search]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(search,'f');
      search.dispatchEvent(new Event('input',{bubbles:true}));`);
    await waitFor("document.querySelectorAll('.desk tbody tr').length===1 && document.querySelector('.desk tbody').textContent.includes('COFFEE')");
    await run("const modToggle=[...document.querySelectorAll('tbody button')].find(b=>b.textContent.startsWith('Item modifiers'));modToggle.click()");
    await waitFor("[...document.querySelectorAll('tbody button')].some(b=>b.textContent==='Add modifier')");
    await run("[...document.querySelectorAll('tbody button')].find(b=>b.textContent==='Add modifier').click()");
    await waitFor("!!document.querySelector('input[name=modifierName]')");
    assert.equal(await run("document.querySelector('input[name=price]').value"),'49.95');
    assert.equal(await run("const price=document.querySelector('input[name=price]');price.value='49.955';price.checkValidity()"),false);
    await run("price.value='49.95';document.querySelector('input[name=modifierName]').value='Gift wrap';document.querySelector('input[name=modifierPrice]').value='20.00'");
    await run(`(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 320;
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      const files = new DataTransfer();
      files.items.add(new File([blob],'product.png',{type:'image/png'}));
      const input = document.querySelector('input[name=photo]');
      input.files = files.files;
      input.form.requestSubmit();
    })()`);
    await waitFor("document.querySelector('tbody img')?.naturalWidth === 128 && document.querySelector('tbody img').naturalHeight === 64");
    assert.deepEqual(modifiers.get('COFFEE'),[{name:'Gift wrap',priceMinor:2000}]);
    assert.equal(prices.get('COFFEE'),4995);
    await run("const remove=document.querySelector('input[name=removePhoto]');remove.click();remove.form.requestSubmit()");
    await waitFor("!document.querySelector('tbody img')");
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Customers').click()");
    await waitFor("document.body.innerText.includes('Add customer')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Add customer').click()");
    await run(`const form=document.querySelector('dialog[open] input[name=code]').form;
      form.elements.code.value='C-1';form.elements.name.value='Test shopper';form.requestSubmit();`);
    await waitFor("document.body.innerText.includes('Purchase history') && [...document.querySelectorAll('button')].some(b=>b.textContent.includes('View items'))");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('View items')).click()");
    await waitFor("document.body.innerText.includes('linked-sale') && document.body.innerText.includes('Tea')");
    await waitFor("!!document.querySelector('input[name=payment]')");
    await run("const f=document.querySelector('input[name=payment]').form;f.elements.payment.value='10';f.elements.reference.value='BANK-17';f.requestSubmit()");
    await waitFor("document.body.innerText.includes('BANK-17') && document.body.innerText.includes('Repayment recorded.')");
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Inventory').click()");
    await waitFor("[...document.querySelectorAll('button')].some(b=>b.textContent==='New purchase order')");
    await run("[...document.querySelectorAll('button')].find(b => b.textContent.includes('+ Add stock')).click()");
    await run("const delivery = document.querySelector('[role=dialog] form'); delivery.elements.quantity.value='3'; delivery.requestSubmit()");
    await waitFor("!document.querySelector('[role=dialog]')");
    assert.deepEqual(quickDelivery.lines,[{sku:'TEA',quantity:3}]);
    assert.ok(quickDelivery.reference);
    await run("[...document.querySelectorAll('button')].find(b => b.textContent === 'Movements').click()");
    await waitFor("document.querySelector('[role=dialog]')?.textContent.includes('+3')");
    await run(`document.querySelector('[aria-label="Close panel"]').click()`);
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='New purchase order').click()");
    await waitFor("!!document.querySelector('input[name=supplier]')");
    await run(`const poForm=document.querySelector('input[name=supplier]').form;
      poForm.elements.reference.value='PO-42';poForm.elements.supplier.value='Tea Co';
      poForm.elements['ordered-0'].value='5';poForm.elements['cost-0'].value='200';poForm.requestSubmit();`);
    await waitFor("document.body.innerText.includes('PO-42 · Tea Co · Open')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('PO-42')).click()");
    await waitFor("[...document.querySelectorAll('button')].some(b=>b.textContent==='Download purchase order')");
    const downloading = new Promise(resolve=>win.webContents.session.once('will-download',(event,item)=>{
      event.preventDefault();resolve(item.getFilename());
    }));
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Download purchase order').click()");
    assert.equal(await Promise.race([downloading,delay(5000,'timeout')]),'purchase-order-PO-42.txt');
    await run(`const receiptForm=document.querySelector('input[name=received-0]').form;
      receiptForm.elements.reference.value='shipment-A';receiptForm.elements['received-0'].value='2';receiptForm.requestSubmit();`);
    await waitFor("document.body.innerText.includes('Partially received') && document.body.innerText.includes('3 outstanding')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='New stock transfer').click()");
    await waitFor("!!document.querySelector('select[name=destination]')");
    await run(`const send=document.querySelector('select[name=destination]').form;
      send.elements.reference.value='TX-1';send.elements.destination.value='Central';
      send.elements['quantity-0'].value='3';send.requestSubmit();`);
    await waitFor("document.body.innerText.includes('TX-1 · To Central · In transit')");
    await run("const store=document.querySelector('.section-head select');store.value='Central';store.dispatchEvent(new Event('change',{bubbles:true}))");
    await waitFor("document.body.innerText.includes('TX-1 · From West · In transit')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('TX-1')).click()");
    await waitFor("!!document.querySelector('[aria-label=\"Received quantity for TEA\"]')");
    await run(`const arrival=document.querySelector('[aria-label="Received quantity for TEA"]').form;
      arrival.elements.reference.value='ARR-1';arrival.elements['quantity-0'].value='3';arrival.requestSubmit();`);
    await waitFor("document.body.innerText.includes('TX-1 · From West · Received')");
    await run("[...document.querySelectorAll('.rail button')].find(b=>b.textContent==='Returns').click()");
    // The branch return inbox loads on entry.
    await waitFor("document.body.innerText.includes('remote-return')");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('remote-return')).click()");
    await waitFor("document.body.innerText.includes('Sold at West · Returned at Central') && document.body.innerText.includes('Approve return')");
    await run("const ref=document.querySelector('input[name=reference]');ref.value='ref-59';ref.form.requestSubmit()");
    await waitFor("document.body.innerText.includes('Adjustment ref REF-59')");
    win.setContentSize(390,844);
    await waitFor("document.querySelector('.menu-trigger').offsetWidth > 0");
    await run("document.querySelector('.menu-trigger').click()");
    assert.ok(await run("document.querySelector('.rail nav').offsetWidth > 0"));
    assert.ok(await run("document.documentElement.scrollWidth <= innerWidth"));
    assert.equal(await run("[...document.links].filter(a => ['#platform','#support'].includes(a.hash)).length"),0);
    const submit = async title => {
      const button = `[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(title)})`;
      await waitFor('!!'+button);
      await run(button+'.click()');
    };
    await submit('Sign out');
    await waitFor("!!document.querySelector('input[name=email]')");
    await run("{ const input=document.querySelector('input[name=email]'); input.value='member@example.test';input.form.requestSubmit(); }");
    await waitFor("!!document.querySelector('[name=loginCode]')");
    await run("{ const c=document.querySelector('[name=loginCode]');c.value='verified';c.form.requestSubmit(); }");
    await submit('Open store');
    await waitFor("document.body.innerText.includes('Till A')");
    expiredStore = true;
    await submit('Catalog');
    await waitFor("document.body.innerText.includes('Email sign-in code')");
    const adminUrl = 'http://127.0.0.1:'+admin.address().port+'/';
    for (const roles of [['admin','support'],['admin'],['support'],['finance']]) {
      duties = roles;
      const route = roles.includes('support') ? '#support' : '#platform';
      await win.loadURL(adminUrl+'#support');
      assert.equal(await run("document.querySelectorAll('nav a').length"),0);
      await submit('Staff sign in');
      await waitFor(`document.querySelector('a[aria-current="page"]')?.hash === '${route}'`);
      await win.loadURL(adminUrl+'#support');
      await waitFor(`document.querySelector('a[aria-current="page"]')?.hash === '${route}'`);
      assert.equal(await run("document.querySelectorAll('nav a').length"),roles.length);
      if (roles.length === 2) {
        await run("document.querySelector('a[href*=platform]').click()");
        await waitFor("document.body.innerText.includes('Merchant directory')");
        await run("document.querySelector('a[href*=support]').click()");
        await waitFor("document.body.innerText.includes('Refresh queue')");
        staffToken=undefined;
        await submit('Refresh queue');
        await waitFor("document.body.innerText.includes('Staff sign in')");
      } else {
        await submit('Sign out');
        await waitFor("document.body.innerText.includes('Staff sign in')");
        assert.equal(staffToken,undefined);
      }
    }
    console.log('Merchant entry, branch switch, sales drilldown, mobile menu and operator routes passed');
  } catch (error) { console.error(error); process.exitCode=1; }
  finally {
    server.close(); admin.close(); win.destroy();
    await rm(profile,{recursive:true,force:true,maxRetries:3}).catch(()=>undefined);
    app.exit(process.exitCode ?? 0);
  }
}
void main().catch(error => { console.error(error); app.exit(1); });
