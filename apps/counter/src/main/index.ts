import { app, BrowserWindow, dialog, ipcMain, screen, shell } from 'electron';
import { receiptText } from '@era/contracts';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { StorageStatus } from '../bridge';
import { backupCounter, maintenanceReady, recoverReceipts, recoveredReceipt, recoveryHistory } from './recovery';
import { openCounterDatabase } from './database';
import { CashierSession } from './cashier-access';
import { activate, pairing } from './pairing';
import { cachedCatalog, refreshCatalog } from './catalog';
import { searchReceipts, cashState, clearRejected, closeShift, commitCash, parkSale, resumeSale, receiptToPrint, sendReceipt, startShift, syncCash } from './cash';
import { printReceipt, printReturn } from './print';
import { registerInvoice,resolveCredit } from './cash';
import { counterReturn, localReturns } from './returns';
import type { ReturnRequest } from '@era/contracts';
import { reportHeartbeat } from './heartbeat';
import { upi } from './upi';
import type { CashInput } from '../bridge';
import type { IpcMainInvokeEvent } from 'electron';

let database: DatabaseSync | undefined;
let heartbeatTimer: ReturnType<typeof setInterval> | undefined;

async function start(): Promise<void> {
  const appPath = app.getAppPath();
  database = openCounterDatabase(
    join(app.getPath('userData'), 'counter.sqlite'),
    join(appPath, 'migrations'),
  );
  const storage = database;
  let heartbeatPending = false;
  function heartbeat() {
    if (heartbeatPending) return;
    heartbeatPending = true;
    void reportHeartbeat(storage, app.getVersion()).then(changed => {
      if (changed) window.webContents.send('counter:shift-changed');
    }).catch(() => undefined).finally(() => { heartbeatPending = false; });
  }
  heartbeat();
  heartbeatTimer = setInterval(heartbeat, 60_000);
  const window = new BrowserWindow({
    width: 900,
    height: 650,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  ipcMain.handle('counter:storage-status', (event): StorageStatus => {
    if (event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('Storage status is restricted to the counter window');
    }
    const row = storage.prepare('PRAGMA user_version').get();
    const catalogAuthorized = !!storage.prepare("SELECT 1 FROM register_settings WHERE key = 'catalog-credential'").get();
    return { schemaVersion: Number(row?.user_version), pairing: pairing(storage), catalogAuthorized };
  });
  ipcMain.handle('counter:activate', (event, code: string) => {
    if (event.senderFrame !== window.webContents.mainFrame) throw new Error('Activation is restricted to the counter window');
    return activate(storage, code).then((identity) => { access.restore(); window.webContents.send('counter:access',access.status()); void access.refresh().catch(()=>undefined); heartbeat(); return identity; });
  });
  ipcMain.handle('counter:catalog', (event) => {
    if (event.senderFrame !== window.webContents.mainFrame) throw new Error('Catalog is restricted to the counter window');
    return cachedCatalog(storage);
  });
  ipcMain.handle('counter:refresh-catalog', (event) => {
    if (event.senderFrame !== window.webContents.mainFrame) throw new Error('Catalog is restricted to the counter window');
    return refreshCatalog(storage);
  });
  let customerWindow:BrowserWindow|undefined;
  let customerSale:import('../bridge').CustomerSale|null=null;
  function updateDisplay(sale:typeof customerSale) {
    customerSale=sale;
    if (customerWindow && !customerWindow.isDestroyed()) customerWindow.webContents.send('display:sale',sale);
  }
  ipcMain.on('display:ready',event=>{
    if (customerWindow && event.senderFrame===customerWindow.webContents.mainFrame) updateDisplay(customerSale);
  });
  ipcMain.on('counter:update-display',(event,sale:typeof customerSale)=>{
    if (event.senderFrame===window.webContents.mainFrame && access.status().active) updateDisplay(sale);
  });
  ipcMain.handle('counter:open-display',async event=>{
    counterOnly(event);
    if (customerWindow) {customerWindow.show();return;}
    const current=screen.getDisplayMatching(window.getBounds());
    const target=screen.getAllDisplays().find(display=>display.id!==current.id);
    customerWindow=new BrowserWindow({title:'Customer display',width:800,height:600,
      ...(target && {x:target.bounds.x,y:target.bounds.y,fullscreen:true}),autoHideMenuBar:true,
      webPreferences:{preload:join(__dirname,'../preload/customer.js'),nodeIntegration:false,contextIsolation:true,sandbox:true}});
    customerWindow.on('closed',()=>{customerWindow=undefined;});
    customerWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    customerWindow.webContents.on('will-navigate',event=>event.preventDefault());
    await customerWindow.loadFile(join(appPath,'dist/renderer/index.html'),{hash:'customer'});
  });
  window.on('closed',()=>customerWindow?.close());
  const access=new CashierSession(storage,value=>{if (!value.active) updateDisplay(null); if (!window.isDestroyed()) window.webContents.send('counter:access',value);});
  const expiry=setInterval(()=>access.expire(),1000);
  const staffRefresh=setInterval(()=>{if (pairing(storage)) void access.refresh().catch(()=>undefined);},60000);
  if (pairing(storage)) void access.refresh().catch(()=>undefined);
  window.on('closed',()=>{clearInterval(expiry);clearInterval(staffRefresh);});
  window.webContents.on('before-input-event',()=>access.activity());
  ipcMain.on('counter:activity',event=>{if (event.senderFrame===window.webContents.mainFrame) access.activity();});
  ipcMain.handle('counter:cashier-access',event=>{windowOnly(event);return access.status();});
  ipcMain.handle('counter:staff-refresh',event=>{windowOnly(event);return access.refresh();});
  ipcMain.handle('counter:unlock',(event,id:string,pin:string)=>{windowOnly(event);return access.unlock(id,pin);});
  ipcMain.handle('counter:lock',event=>{windowOnly(event);access.lock();});
  function counterOnly(event:IpcMainInvokeEvent) {
    windowOnly(event);
    return access.require();
  }
  function windowOnly(event: IpcMainInvokeEvent) {
    if (event.senderFrame !== window.webContents.mainFrame) throw new Error('Checkout is restricted to the counter window');
  }
  let backingUp = false;
  ipcMain.handle('counter:backup', async (event, forUpdate: boolean) => {
    counterOnly(event);
    if (backingUp) throw new Error('A backup is already in progress');
    if (forUpdate === true) maintenanceReady(storage);
    backingUp = true;
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g,'-');
      const result = await dialog.showSaveDialog(window,{
        title: 'Save register backup', defaultPath: `era-counter-${stamp}.sqlite`,
        filters: [{ name: 'SQLite backup', extensions: ['sqlite'] }],
      });
      if (result.canceled || !result.filePath) return false;
      if (forUpdate === true) maintenanceReady(storage);
      backupCounter(storage,result.filePath);
      if (forUpdate === true) app.quit();
      return true;
    } finally { backingUp = false; }
  });
  ipcMain.handle('counter:recovery-history', (event, id?: string) => {
    counterOnly(event);
    return recoveryHistory(storage, id);
  });
  let recovering: ReturnType<typeof recoverReceipts> | undefined;
  ipcMain.handle('counter:recover-receipts', (event) => {
    counterOnly(event);
    recovering ??= recoverReceipts(storage).finally(() => { recovering = undefined; });
    return recovering;
  });
  ipcMain.handle('counter:print-recovered-receipt', (event, register: string, id: string) => {
    counterOnly(event);
    return printReceipt(recoveredReceipt(storage,register,id));
  });
  ipcMain.handle('counter:search-receipts',(event,filter)=>{
    counterOnly(event);
    return searchReceipts(storage,filter);
  });
  ipcMain.handle('counter:cash-state', (event) => { counterOnly(event); return cashState(storage); });
  ipcMain.handle('counter:register-invoice',(event,id:string,details?:import('@era/contracts').RegistrationDetails)=>{
    counterOnly(event);
    access.require();
    return registerInvoice(storage,id,details);
  });
  ipcMain.handle('counter:park-sale',(event,id: string,lines: CashInput['lines'],customerCode?: string) => { counterOnly(event); return parkSale(storage,id,lines,customerCode); });
  ipcMain.handle('counter:resume-sale',(event,id: string) => { counterOnly(event); return resumeSale(storage,id); });
  ipcMain.handle('counter:clear-rejected', (event, id: string) => {
    counterOnly(event);
    if (syncing) throw new Error('Wait for the current sync attempt to finish');
    return clearRejected(storage, id);
  });
  ipcMain.handle('counter:open-shift', (event, amount: number) => { counterOnly(event); return startShift(storage, amount,undefined,access.require().id); });
  ipcMain.handle('counter:close-shift', (event, amount: number) => { counterOnly(event);
    const result = closeShift(storage, amount, access.require().id);
    access.lock();
    return { ...result, state: cashState(storage) }; });
  ipcMain.handle('counter:resolve-credit',(event,id:string)=>{counterOnly(event);access.require();return resolveCredit(storage,id);});
  ipcMain.handle('counter:cash-sale', (event, input: CashInput) => { counterOnly(event); return commitCash(storage, input,access.require()); });
  ipcMain.handle('counter:upi', (event, input?: CashInput) => { counterOnly(event); return upi(storage, input); });
  let syncing: ReturnType<typeof syncCash> | undefined;
  ipcMain.handle('counter:sync-cash', async (event,id?: string) => {
    counterOnly(event);
    if (id !== undefined) {
      if (typeof id !== 'string' || !id) throw new Error('Select a queued receipt');
      while (syncing) await syncing.catch(() => undefined);
    }
    syncing ??= syncCash(storage,id).finally(() => { syncing = undefined; heartbeat(); });
    return syncing;
  });
  ipcMain.handle('counter:returns', (event) => { counterOnly(event); return localReturns(storage); });
  ipcMain.handle('counter:change-return', (event, id: string, action: 'create' | 'get' | 'cancel', draft?: ReturnRequest) => {
    counterOnly(event);
    return counterReturn(storage,id,action,draft);
  });
  ipcMain.handle('counter:print-return', (event, id: string) => {
    counterOnly(event);
    const receipt = localReturns(storage).find(({ draft }) => draft.id === id)?.receipt;
    if (receipt?.status !== 'complete') throw new Error('Completed return not found');
    return printReturn(receipt);
  });
  ipcMain.handle('counter:send-receipt',(event,id:string,channel:'sms'|'email'|'whatsapp'|'whatsapp-draft',recipient:string)=>{
    counterOnly(event);
    if (channel==='whatsapp-draft') {
      if (!/^\+[1-9]\d{6,14}$/.test(recipient)) throw new Error('Use an international mobile number');
      const sale=receiptToPrint(storage,id);
      const url=new URL('https://wa.me/'+recipient.slice(1));
      url.searchParams.set('text',receiptText(sale.payload,id,new Date(sale.occurredAt),sale.registerId,sale.registration));
      return shell.openExternal(url.href);
    }
    return sendReceipt(storage,id,channel,recipient);
  });
  ipcMain.handle('counter:print-receipt', (event, id: string,firstPrint?:boolean) => {
    counterOnly(event);
    const sale=receiptToPrint(storage,id);
    const drawer=firstPrint===true && (!sale.payload.tender || !!sale.payload.cashPortionMinor) && !!process.env.ERA_PRINTER_HOST &&
      process.env.ERA_PRINTER_DRAWER==='1' && !!storage.prepare("INSERT OR IGNORE INTO register_settings VALUES (?, '1')").run('drawer-'+id).changes;
    return printReceipt(sale,drawer,firstPrint === true);
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  await window.loadFile(join(appPath, 'dist/renderer/index.html'));
}

app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { clearInterval(heartbeatTimer); database?.close(); });

void app.whenReady().then(start).catch((error: unknown) => {
  console.error(error);
  app.exit(1);
});
