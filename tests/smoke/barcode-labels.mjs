import assert from 'node:assert/strict';
import { BrowserWindow, nativeImage } from 'electron';
import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource, MultiFormatReader } from '@zxing/library';

export async function checkBarcodeLabels(run,waitFor,codes) {
  await waitFor("[...document.querySelectorAll('button')].some(b=>b.textContent==='Print barcode labels')");
  await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Print barcode labels').click()");
  await waitFor("!!document.querySelector('[aria-label=\"Label copies for COFFEE\"]')");
  await run(`const setCopies=(sku,n)=>{
    const field=document.querySelector('[aria-label="Label copies for '+sku+'"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,n);
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }; setCopies('COFFEE','2');setCopies('TEA','1');`);
  await waitFor("document.querySelectorAll('.label-previews svg').length===2");
  await run(`const frame=document.querySelector('iframe.label-printer');
    frame.contentWindow.print=()=>{window.labelDialogOpened=true;};
    [...document.querySelectorAll('button')].find(b=>b.textContent==='Print 3 labels').click();`);
  assert.ok(await run('window.labelDialogOpened'));
  const markup=await run("document.querySelector('iframe.label-printer').contentDocument.documentElement.outerHTML");
  const page=new BrowserWindow({show:false,width:900,height:900,webPreferences:{offscreen:true,backgroundThrottling:false}});
  try {
    await page.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(markup));
    const pdf=await page.webContents.printToPDF({preferCSSPageSize:true,printBackground:true});
    const objects=pdf.toString('latin1');
    assert.equal(objects.match(/\/Type\s*\/Page\b/g)?.length,3);
    const box=objects.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
    assert.ok(box && Math.abs(Number(box[1])-50*72/25.4)<1 && Math.abs(Number(box[2])-30*72/25.4)<1,'PDF must match selected label stock');

    // Render the complete sheet at thermal-printer resolution, independent of the runner display.
    const renderer=page.webContents.debugger;
    renderer.attach();
    await renderer.sendCommand('Emulation.setDeviceMetricsOverride',{
      width:900,height:900,deviceScaleFactor:203/96,mobile:false,
    });
    const bounds=await page.webContents.executeJavaScript(`[...document.querySelectorAll('.barcode-label')]
      .map(el=>el.getBoundingClientRect().toJSON())`);
    const decoded=[];
    for (const {x,y,width:cssWidth,height:cssHeight} of bounds) {
      const {data}=await renderer.sendCommand('Page.captureScreenshot',{
        format:'png',captureBeyondViewport:true,clip:{x,y,width:cssWidth,height:cssHeight,scale:1},
      });
      const label=nativeImage.createFromBuffer(Buffer.from(data,'base64'),{scaleFactor:1});
      const {width,height}=label.getSize();
      const pixels=label.toBitmap();
      const gray=Uint8ClampedArray.from({length:width*height},(_,i)=>pixels[i*4]);
      assert.ok(Math.abs(width-50*203/25.4)<3 && Math.abs(height-30*203/25.4)<3,'Expected a 203 DPI label bitmap');
      decoded.push(new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray,width,height)))).getText());
    }
    renderer.detach();
    assert.deepEqual(decoded,[codes.COFFEE,codes.COFFEE,codes.TEA]);
    await run(`const stock=document.querySelector('.label-printer').closest('form').querySelector('select');
      stock.value='1';stock.dispatchEvent(new Event('change',{bubbles:true}));`);
    await waitFor("document.querySelector('.label-previews .barcode-label').style.width==='70mm'");
    await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Print 3 labels').click()");
    const wide=await run("document.querySelector('iframe.label-printer').contentDocument.documentElement.outerHTML");
    await page.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(wide));
    const widePdf=(await page.webContents.printToPDF({preferCSSPageSize:true})).toString('latin1');
    const wideBox=widePdf.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
    assert.ok(wideBox && Math.abs(Number(wideBox[1])-70*72/25.4)<1 && Math.abs(Number(wideBox[2])-40*72/25.4)<1);
    assert.equal(widePdf.match(/\/Type\s*\/Page\b/g)?.length,3);
  } finally { page.destroy(); }
  await run("[...document.querySelectorAll('button')].find(b=>b.textContent==='Print barcode labels').click()");
}
