import { StoreLogin } from './modules/onboarding/store-login';
import { StaffLogin } from './modules/onboarding/staff-login';
import 'reflect-metadata';
import { ArgumentsHost, Catch, Controller, Get, HttpException, Module, ServiceUnavailableException } from '@nestjs/common';
import { BaseExceptionFilter, HttpAdapterHost, NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { HealthResponseV1 } from '@era/contracts';
import { openDatabase } from './database';
import { MERCHANT_DATABASE, MerchantController } from './modules/merchant/merchant.controller';
import { OnboardingController } from './modules/onboarding/onboarding';
import { PlatformController } from './modules/onboarding/platform';
import { CatalogController } from './modules/catalog/catalog';
import { CashController } from './modules/cash/cash';
import { ReturnsController } from './modules/cash/returns';
import { RecoveryController } from './modules/cash/recovery';
import { DigitalReceipts } from './modules/cash/digital-receipts';
import { EInvoices } from './modules/cash/e-invoice';
import { Customers } from './modules/merchant/customers';
import { Cashiers } from './modules/cash/cashiers';
import { ClosesController } from './modules/cash/closes';
import { Transfers } from './modules/catalog/transfers';
import { PurchaseOrders } from './modules/catalog/purchase-orders';
import { InventoryController } from './modules/catalog/inventory';
import { BillingController } from './modules/merchant/billing';
import { SupportController } from './modules/support/support';
import { PaymentsController } from './modules/payments/payments';
import { MerchantWebhooks } from './modules/merchant/webhooks';
import { BranchShifts } from './modules/cash/branch-shifts';
import { MerchantSignup } from './modules/onboarding/signup';

const database = openDatabase();

type TracedRequest = IncomingMessage & {
  startedAt: number; params?: { merchantId?: string }; route?: { path: string };
};

@Catch()
class ApiErrorFilter extends BaseExceptionFilter {
  override catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const req = http.getRequest<TracedRequest>();
    const res = http.getResponse<ServerResponse>();
    console.error(JSON.stringify({
      requestId: res.getHeader('x-request-id'), merchant: req.params?.merchantId ?? null,
      endpoint: req.route?.path ?? req.url?.split('?')[0], method: req.method,
      status: error instanceof HttpException ? error.getStatus() : 500,
      durationMs: Date.now() - req.startedAt,
    }));
    super.catch(error, host);
  }
}

@Controller('v1/health')
class HealthController {
  @Get()
  async readiness(): Promise<HealthResponseV1> {
    try {
      await database.query('SELECT 1');
      return { version: 1, status: 'ok' };
    } catch {
      const response: HealthResponseV1 = { version: 1, status: 'unavailable' };
      throw new ServiceUnavailableException(response);
    }
  }
}

@Module({
  controllers: [StoreLogin, StaffLogin, HealthController, MerchantController, OnboardingController, PlatformController, CatalogController, CashController, Customers, Cashiers, DigitalReceipts, EInvoices, ReturnsController, ClosesController, RecoveryController, InventoryController, Transfers, PurchaseOrders, BillingController, SupportController, PaymentsController, MerchantWebhooks, BranchShifts, MerchantSignup],
  providers: [{ provide: MERCHANT_DATABASE, useValue: database }],
})
class ApiModule {
  async onApplicationShutdown(): Promise<void> {
    await database.end();
  }
}

async function main(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(ApiModule, { rawBody: true });
  app.use((req: TracedRequest, res: ServerResponse, next: () => void) => {
    req.startedAt = Date.now();
    const id = req.headers['x-request-id'];
    res.setHeader('x-request-id', typeof id === 'string' && /^[a-zA-Z0-9._-]{1,80}$/.test(id) ? id : randomUUID());
    next();
  });
  const origins = [process.env.ERA_MERCHANT_ORIGIN, process.env.ERA_ADMIN_ORIGIN]
    .filter((value): value is string => Boolean(value))
    .map(value => {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol) || value !== url.origin)
        throw new Error('Configure ERA browser origins as exact HTTP(S) origins without a trailing slash');
      return value;
    });
  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });
  app.useGlobalFilters(new ApiErrorFilter(app.get(HttpAdapterHost).httpAdapter));
  app.useBodyParser('json', { limit: '256kb' });
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3001);
  if (process.env.ERA_API_HOST) await app.listen(port, process.env.ERA_API_HOST);
  else await app.listen(port);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
