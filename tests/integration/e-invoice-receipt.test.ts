import { expect,it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SaleReceipt } from '../../apps/counter/src/SaleReceipt';
import type { CashReceiptV1,SyncRequestV1 } from '@era/contracts';

it('prints the registered IRN, provider QR and e-way bill alongside the returns code',()=>{
  const sale:SyncRequestV1<CashReceiptV1>={version:1,merchantId:'store',branchId:'branch',registerId:'till',
    operationId:'sale',occurredAt:'2026-11-27T10:05:00Z',payload:{kind:'cash_sale',shiftId:'shift',currency:'INR',
      discountMinor:0,tenderedMinor:100,lines:[{sku:'A',product:'Notebook',quantity:1,unitMinor:100}]}};
  const registration={irn:'a'.repeat(64),signedQr:'test.header.signature',acknowledgement:'123',acknowledgedAt:'2026-11-27',
    ewayNumber:'123456789012'};
  const receipt=renderToStaticMarkup(createElement(SaleReceipt,{sale:{...sale,registration}}));
  expect(receipt).toContain(registration.irn);
  expect(receipt).toContain(registration.ewayNumber);
  expect(receipt).toContain('IRP signed invoice QR');
  expect(receipt).toContain('Receipt ID for returns');
  expect(renderToStaticMarkup(createElement(SaleReceipt,{sale}))).not.toContain('Registered e-invoice');
});
