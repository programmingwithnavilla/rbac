# Advanced Extensibility — Senior / Staff track

این مسیر ادامه‌ی ۱۴ مثال پایه در پروژه است. هدف صرفاً اضافه کردن Interface و Design Pattern نیست؛ هر تمرین باید یک failure mode واقعی را حل کند و یک Extension Point داشته باشد که با اضافه کردن یک Provider جدید، بدون دستکاری هسته قابل توسعه باشد.

## 1. Scoped Command Bus

پوشه: `src/extensibility/scoped-command-bus/`

**چالش:** Handlerهای Command در ماژول‌های مستقل زندگی می‌کنند. Bus در زمان طراحی از آن‌ها خبر ندارد، ولی باید بتواند آن‌ها را پیدا کند و وابستگی‌های Request-scoped را درست Resolve کند. نوع نتیجه‌ی هر Command نیز باید برای مصرف‌کننده قابل استنتاج باشد.

- `Command<TResult>`: قرارداد نتیجه‌ی Command به‌کمک phantom type؛ بدون فیلد Runtime اضافی.
- `@Handles(CommandType)`: ارتباط نوع Command و Handler را در زمان کامپایل بررسی می‌کند.
- `DiscoveryService`: Providerها را در زمان bootstrap پیدا می‌کند؛ ثبت تکراری Command باعث خطای startup می‌شود.
- `ModuleRef.resolve(..., contextId, { strict: false })`: تنها مرز Resolution پویا؛ Handlerها با constructor injection عادی وابستگی می‌گیرند.
- `openScope()`: یک ContextId منطقی برای چند dispatch می‌سازد. Contextهای هم‌زمان ایزوله‌اند. Providerهای request-scoped در همان Scope مشترک می‌مانند، حتی اگر از ماژول‌های مستقل باشند.

```typescript
class Discount extends Command<{ amountCents: number }> {
  constructor(readonly totalCents: number) {
    super();
  }
}

@Injectable()
@Handles(Discount)
class DiscountHandler implements CommandHandler<Discount> {
  execute(command: Discount) {
    return { amountCents: Math.floor(command.totalCents / 10) };
  }
}

@Module({ providers: [DiscountHandler] })
class DiscountModule {}
```

فقط DiscountModule را import کنید. Bus و Handlerهای قدیمی تغییری نمی‌کنند. Handler باید با class token خودش ثبت شود تا Resolution بین ماژول‌ها مبهم نباشد. Pluginها جزو کد مورداعتماد برنامه‌اند، نه Sandbox یا Pluginهای بازگذاری‌شده در زمان اجرا.

```bash
curl -X POST http://127.0.0.1:3000/extensibility/advanced/commands/quote \
  -H 'Content-Type: application/json' \
  -d '{"quantity":3,"unitPriceCents":500}'
```

`quote.scopeId` و `audit.scopeId` باید برابر باشند؛ درخواست بعدی Scope دیگری دارد.

**تمرین:** Command جدیدی تعریف کنید که سرویس Request-scoped را inject می‌کند؛ Handlerها در یک Module مستقل باشند و نتیجه‌ی صحیح به‌صورت compile-time از `scope.execute(command)` استنتاج شود.

## 2. Dependency-aware Saga Workflow

پوشه: `src/extensibility/workflow-engine/`

**چالش:** Checkout شامل رزرو موجودی، پرداخت و ثبت سفارش است. افزودن مرحله‌ی جدید نباید یک سرویس Orchestrator عظیم بسازد. مرتب‌سازی دستی با عدد اولویت نیز نمی‌تواند وابستگی‌ها یا چرخه را تشخیص دهد.

```text
reserve-stock -> charge-payment -> save-order
                  failure: PAYMENT_DECLINED
              <- release-stock
```

- هر Step وابستگی‌هایش را با `dependsOn` اعلام می‌کند؛ موتور با DFS در startup ترتیب اجرای DAG را می‌سازد و Dependency گم‌شده، تکراری و Cycle را رد می‌کند.
- در Checkout هر Step، در صورت موفقیت، Compensation خودش را برمی‌گرداند. در خطا اثرهای موفق به‌ترتیب معکوس جبران می‌شوند.
- شکست یک Compensation مانع تلاش برای سایر جبران‌ها نمی‌شود. نتیجه بین `completed`، `rolled-back` و `compensation-failed` تفاوت می‌گذارد.
- Inventory، Payment و OrderStore پشت Port هستند و می‌توانند با Adapter هم‌زمان یا async جایگزین شوند.

```typescript
@Injectable()
class QualityGate implements WorkflowStep<CheckoutContext> {
  readonly name = 'quality-gate';
  readonly dependsOn = ['save-order'];

  execute(context: CheckoutContext) {
    if (context.input.quantity > 5) {
      throw new StepRejected('QUALITY_GATE_REJECTED');
    }
  }
}

// Composition root
WorkflowModule.register([QualityGate]);
```

```bash
BASE=http://127.0.0.1:3000/extensibility/advanced/workflow
curl "$BASE/plan"
curl -i -X POST "$BASE/checkouts" -H 'Content-Type: application/json' \
  -d '{"sku":"book","quantity":2,"payment":"declined"}'
curl -i -X POST "$BASE/checkouts" -H 'Content-Type: application/json' \
  -d '{"sku":"book","quantity":2,"payment":"approved"}'
```

در پرداخت Declined پاسخ 409 با جزئیات Rollback و بدون خطای خصوصی Adapter دریافت می‌کنید. موجودی دوباره آزاد می‌شود. در صورت شکست جبران، پاسخ 503 است.

**تمرین:** مرحله‌ی تخصیص کوپن یا Fraud Gate را اضافه کنید. تست کنید هم ترتیب ساخت DAG درست است و هم شکست مرحله بعد از save-order باعث جبران تمام اثرهای موفق می‌شود.

**Trade-off:** این Saga درون یک process و با اجرای سریال مراحل است. هر Step باید شکست‌های داخلی خودش را پاکسازی کند و فقط پس از تکمیل اثر، Compensation برگرداند. Durable workflow، recovery پس از crash، پرداخت واقعی، timeout و reconciliation نیازمند زیرساخت مجزا هستند.

## 3. Transactional Outbox + Idempotent Consumers

پوشه: `src/extensibility/transactional-outbox/`

**چالش:** اگر ثبت سفارش موفق شود ولی ارسال رویداد شکست بخورد، Side Effectها از بین می‌روند. Retry تمام Subscriberها هم ممکن است Side Effect قبلی را دوباره اجرا کند.

```text
PlaceOrder + Idempotency-Key
        |
        v
[ atomic order + outbox event commit ]
        |
        v
delivery rows per recipient
        |
        v
claim lease -> handler -> fenced settlement
                    | success -> delivered
                    | failure -> retry/backoff -> dead
```

- یک Idempotency Key با Payload یکسان همان سفارش و Event ID را برمی‌گرداند؛ استفاده مجدد با Payload متفاوت Conflict است.
- Order و Event در یک commit منطقی قرار می‌گیرند؛ Recipientها در همان زمان snapshot می‌شوند.
- Worker با atomic claim، lease و unique fencing token رقابت Workerهای هم‌زمان را مدیریت می‌کند. Worker قدیمی اجازه‌ی overwrite نتیجه‌ی lease جدید را ندارد.
- Retry مستقل، exponential backoff، محدودیت attempt، batch size و وضعیت terminal `dead` برای هر Subscriber.
- Handlerهای نمونه با Event ID deduplicate می‌کنند؛ Delivery ممکن است بیش از یک بار اتفاق بیفتد (acknowledgement loss).
- `OutboxStore` هم Adapter async و هم in-memory را می‌پذیرد. Clock قابل inject است، بنابراین تست backoff نیازی به sleep ندارد.

```typescript
@Injectable()
class ReceiptSubscriber implements OutboxHandler {
  readonly name = 'receipt';
  private readonly received = new Set<string>();

  handle(event: OrderPlacedEvent) {
    if (this.received.has(event.id)) return;
    // perform the demo side effect here
    this.received.add(event.id);
  }
}

// Composition root: snapshot subscribers on newly placed orders
OutboxModule.register([ReceiptSubscriber], { maxAttempts: 4 });
```

```bash
BASE=http://127.0.0.1:3000/extensibility/advanced/outbox
curl -X POST "$BASE/orders" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: demo-key' -d '{"amountCents":1500}'
# همان پاسخ با replayed=true (بدون ایجاد سفارش مجدد)
curl -X POST "$BASE/orders" -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: demo-key' -d '{"amountCents":1500}'
curl -X POST "$BASE/drain"
# ORDER_ID و EVENT_ID از پاسخ ساخت سفارش
curl "$BASE/orders/ORDER_ID"
curl "$BASE/events/EVENT_ID"
```

**تمرین:** Adapter دیتابیس را جایگزین کنید. `place()` در یک تراکنش Order و Outbox بنویسد؛ claim و settle به‌صورت Atomic و با fencing token اجرا شوند؛ idempotency key با unique constraint و scope مشتری ثبت شود. Deduplication واقعی مصرف‌کننده نیز باید پایدار و اتمیک با Side Effect باشد.

**Trade-off:** پیاده‌سازی فعلی شبیه‌ساز تک‌پردازه‌ای در حافظه است، نه queue توزیع‌شده یا Durable Outbox. Worker به‌صورت دستی drain می‌شود، Scheduler خارجی و timeout/cancellation Handler ندارد. Lease منقضی می‌تواند باعث تحویل تکراری شود؛ fencing فقط از overwrite نتیجه‌ی جدید جلوگیری می‌کند. داده با restart از دست می‌رود. Recipient جدید فقط برای Eventهای بعدی منظور می‌شود.

## 4. Hierarchical RBAC + Attribute/Resource Policies

پوشه: `src/extensibility/rbac/`

**چالش:** یک Guard که فقط role یا permission را می‌خواند، جلوی دسترسی به سند یک Tenant دیگر یا ویرایش منبع قفل‌شده را نمی‌گیرد. همچنین افزودن شرط جدید نباید باعث رشد if/else در Guard و Domain Service شود.

```text
Trusted principal (from demo authentication)
            |
            v
Role graph: compile inheritance + explicit denies
            |
            v
Mandatory tenant boundary + required role grants
            |
            v
Resource policies: allow / deny / abstain
            |
            v
deny overrides allow; default deny
            |
            v
Mutation of versioned document (compare-and-set)
```

- Role graph در startup کامپایل می‌شود؛ Cycle یا Parent ناموجود خطا می‌دهد.
- Explicit Deny حتی در صورت داشتن Role مجاز پیروز است.
- Tenant و Role checks پیش‌شرط اجباری هستند؛ Policy جدید نمی‌تواند آن‌ها را دور بزند.
- `ReadDocument`، `OwnerOrManager` و `LockedDocument` سیاست‌های مستقل‌اند؛ `DocumentAccessService` تصمیم‌ها را ترکیب می‌کند. خطای Policy نیز fail-closed است.
- بررسی Policy در Application Service انجام می‌شود، بنابراین استفاده از سرویس خارج HTTP هم نمی‌تواند authorization را حذف کند.
- Cross-tenant و Missing هر دو 404 هستند. خطای داخلی Policy به کلاینت داده نمی‌شود.
- `expectedVersion` برای optimistic concurrency: نوشتن با نسخه‌ی قدیمی 409 می‌دهد.

```typescript
@Injectable()
class TeamPolicy implements DocumentPolicy {
  readonly name = 'team-write';

  evaluate(context: DocumentPolicyContext): PolicyEffect {
    if (context.action === 'write' && context.document.id === 'team') {
      return 'allow';
    }
    return 'abstain';
  }
}

RbacModule.register(demoRolePermissions, [TeamPolicy]);
```

```bash
BASE=http://127.0.0.1:3000/extensibility/advanced/documents
curl -i "$BASE/own" -H 'Authorization: Bearer demo-viewer'
# Even admin cannot access another tenant
curl -i "$BASE/foreign" -H 'Authorization: Bearer demo-admin'
# Owner + permission + current version: 200
curl -i -X PATCH "$BASE/own" -H 'Authorization: Bearer demo-editor' \
  -H 'Content-Type: application/json' -d '{"title":"updated","expectedVersion":1}'
# Repeat with stale version: 409
curl -i -X PATCH "$BASE/own" -H 'Authorization: Bearer demo-editor' \
  -H 'Content-Type: application/json' -d '{"title":"stale","expectedVersion":1}'
# Locked document cannot be edited by admin either: 403
curl -i -X PATCH "$BASE/locked" -H 'Authorization: Bearer demo-admin' \
  -H 'Content-Type: application/json' -d '{"title":"invalid","expectedVersion":1}'
```

**تمرین:** Policy جدیدی برای document classification یا team collaboration اضافه کنید؛ تست کنید یک allow جدید نتواند Tenant mismatch، Explicit Deny یا Lock را bypass کند.

**Trade-off:** Principalها با credentialهای نمایشی و عمومی ساخته می‌شوند. Auth واقعی یا مدیریت کاربران وجود ندارد. Repository هم درون‌حافظه‌ای است و سیاست‌ها synchronous هستند. در Adapter واقعی، authorization و mutation باید روی snapshot/transaction سازگار با version check اجرا شوند. این ماژول آزمایشگاه طراحی است، نه سامانه آماده‌ی امنیتی.

## Quality gates

```bash
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
npx tsc --noEmit --incremental false
npx eslint 'src/**/*.ts' 'test/**/*.ts'
```

در TypeScript حالت strict، noImplicitReturns و noFallthroughCasesInSwitch فعال است. تست‌ها علاوه بر happy path، Extension Contract، startup failure، concurrency، fail-closed policy، rollback و retry را بررسی می‌کنند.

سناریوهای End-to-End در `test/advanced-extensibility.e2e-spec.ts` قرار دارند و نیازمند مجوز bind پورت محلی هستند. سرویس‌ها بدون bind پورت نیز از طریق Nest TestingModule تست می‌شوند.
