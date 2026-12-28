# NestJS Extensibility Lab

مجموعه‌ای از چالش‌های عملی توسعه‌پذیری در NestJS 11. هدف این تمرین‌ها این است که چرخه‌ی اضافه کردن قابلیت جدید، معمولاً به اضافه کردن یک پیاده‌سازی و ثبت آن در Composition Root محدود شود و نیاز به تغییر مکرر سرویس‌های اصلی نداشته باشیم (Open/Closed Principle).

چهارده مثال پایه و سه ماژول پیشرفته‌ی جدید (به‌اضافه‌ی ارتقای RBAC موجود) مستقل‌اند و در `src/extensibility/` قرار دارند. ماژول `ExtensibilityModule` آن‌ها را در اپلیکیشن اصلی جمع می‌کند. مسیر اولیه‌ی `GET /` همچنان برقرار است.

## مسیر پیشرفته (Senior)

علاوه بر مثال‌های پایه، چهار سناریوی معماری جدی‌تر هم پیاده شده‌اند:

- Scoped Command Bus: کشف خودکار Handler، Type-safe Command/Result و ساخت Scope پویا
- Saga Workflow: گراف وابستگی مراحل، بررسی Cycle در Startup و Compensation معکوس
- Transactional Outbox: Idempotency، lease، Fencing Token، Retry مستقل و Dead status
- RBAC پیشرفته: ارث‌بری Role، Deny Override، Tenant isolation، Resource policy و Optimistic concurrency

شرح مسئله، قرارداد توسعه، Trade-offها و نمونه درخواست‌های این مسیر: [Advanced Extensibility](docs/advanced-extensibility.md).

## اجرا

نیازمندی: Node.js 20 یا جدیدتر (با Node.js 22 تست شده است).

```bash
nvm use # optional, if using nvm
npm ci
npm run start:dev
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
```

سرور برای ایمنی مثال‌های آموزشی فقط روی loopback (به‌صورت پیش‌فرض `http://127.0.0.1:3000`) اجرا می‌شود. هیچ پکیج، دیتابیس، کلید API یا سرویس خارجی جدیدی برای تمرین‌ها لازم نیست.

## چالش‌ها و APIها

همه‌ی مسیرهای جدول زیر، به استثنای مسیر نسخه‌بندی، با پیشوند `/extensibility` ارائه می‌شوند.

| # | پوشه / ماژول | مسئله و مکانیزم توسعه | آزمایش HTTP |
|---|---|---|---|
| 1 | `custom-providers` | جایگزینی آداپتر با Injection Token، `useClass`، `useValue`، `useExisting` و `useFactory` | POST `/providers/send` |
| 2 | `strategies` | اضافه کردن روش ارسال بدون تغییر سرویس قیمت‌گذاری | GET `/strategies`، GET `/strategies/express?weight=1500` |
| 3 | `dynamic-config` | پیکربندی مستقل چند مصرف‌کننده با `ConfigurableModuleBuilder`، `register` و `registerAsync` | GET `/config/plain?message=hello`، GET `/config/priority?message=hello` |
| 4 | `plugins` | کشف Plugin از ماژول دیگر با Decorator، DiscoveryService و Lifecycle Hook | GET `/plugins`، POST `/plugins/reverse` |
| 5 | `pipeline` | اضافه، حذف و ترتیب‌دهی مراحل پردازش بدون تغییر Orchestrator | POST `/pipeline` |
| 6 | `events` | اضافه کردن Subscriber به رویداد دامنه، بدون تغییر OrdersService | POST `/events/orders` |
| 7 | `rbac` | افزودن نقش و Permission با Metadata و Guard عمومی | GET/POST/DELETE `/rbac/documents` |
| 8 | `cross-cutting` | افزودن Response Envelope و نگاشت خطای دامنه با Interceptor/Filter | GET `/cross-cutting/invoices/invoice-1` |
| 9 | `pipes` | Pipe قابل پیکربندی به ازای Route با Mixin و DI | GET `/pipes/slug?name=Cafe%20Au%20Lait` |
| 10 | `scopes` | تفاوت Singleton، Request و Transient و اثر آن‌ها روی مصرف‌کننده | GET `/scopes` |
| 11 | `lazy-loading` | ساخت اختیاری گراف DI به‌وسیله LazyModuleLoader | GET `/lazy/status`، GET `/lazy/report?count=10` |
| 12 | `versioning` | اضافه کردن نسخه‌ی API بدون شکستن قرارداد قبلی | GET `/v1/extensibility/catalog/book-1`، GET `/v2/extensibility/catalog/book-1` |
| 13 | `feature-registration` | Infrastructure مشترک و Provider نام‌دار مستقل با `forRoot/forFeature` | POST/GET `/repositories/books/one` و `/repositories/notes/one` |
| 14 | `request-context` | انتقال Context با Middleware و AsyncLocalStorage بدون Request Scope | GET `/context` |

## نمونه درخواست‌ها

```bash
BASE=http://127.0.0.1:3000/extensibility

# 1. Custom provider
curl -X POST "$BASE/providers/send" -H 'Content-Type: application/json' -d '{"message":"Hello"}'

# 2. Strategy (weight in grams, amount in cents)
curl "$BASE/strategies/express?weight=1500"

# 3. Isolated module instances
curl "$BASE/config/plain?message=hello"
curl "$BASE/config/priority?message=hello"

# 4. Plugin
curl "$BASE/plugins"
curl -X POST "$BASE/plugins/reverse" -H 'Content-Type: application/json' -d '{"input":"abc"}'

# 5. Processing pipeline
curl -X POST "$BASE/pipeline" -H 'Content-Type: application/json' -d '{"text":"  mail   me@example.com  "}'

# 6. Events
curl -X POST "$BASE/events/orders" -H 'Content-Type: application/json' -d '{"amountCents":1250}'

# 7. RBAC demo — 401 without auth, 403 for viewer writes
curl -i "$BASE/rbac/documents"
curl -i -X POST "$BASE/rbac/documents" -H 'Authorization: Bearer demo-viewer'
curl -i -X POST "$BASE/rbac/documents" -H 'Authorization: Bearer demo-editor'
curl -i -X DELETE "$BASE/rbac/documents" -H 'Authorization: Bearer demo-admin'

# 8. Interceptor / exception filter
curl "$BASE/cross-cutting/invoices/invoice-1"
curl -i "$BASE/cross-cutting/invoices/missing"

# 9. Two pipe configurations
curl --get "$BASE/pipes/slug" --data-urlencode 'name=Café Au Lait'
curl --get "$BASE/pipes/key" --data-urlencode 'name=Café Au Lait'

# 10. Run twice to see requestIds change, with stable singleton/consumer IDs
curl "$BASE/scopes"
curl "$BASE/scopes"

# 11. First invocation initializes optional module
curl "$BASE/lazy/status"
curl "$BASE/lazy/report?count=10"
curl "$BASE/lazy/status"

# 12. Both API contracts
curl http://127.0.0.1:3000/v1/extensibility/catalog/book-1
curl http://127.0.0.1:3000/v2/extensibility/catalog/book-1

# 13. Same id in two isolated collections
curl -X POST "$BASE/repositories/books/one" -H 'Content-Type: application/json' -d '{"value":"book"}'
curl -X POST "$BASE/repositories/notes/one" -H 'Content-Type: application/json' -d '{"value":"note"}'
curl "$BASE/repositories/books/one"
curl "$BASE/repositories/notes/one"

# 14. Request id header equals id propagated through async calls
curl -i "$BASE/context"
```

## تمرین توسعه‌ی هر ماژول (Extension Challenge)

برای هر سناریو، یک فایل `*.spec.ts` وجود دارد که مرز توسعه را آزمایش می‌کند. ابتدا تست همان ماژول را اجرا کنید. سپس تمرین را بدون تغییر هسته انجام دهید.

| # | قابلیت جدید پیشنهادی | کدام فایل/نقطه تغییر می‌کند؟ | چه چیزی نباید تغییر کند؟ |
|---|---|---|---|
| 1 | اضافه کردن Transport دیگر | پیاده‌سازی `NotificationTransport` و Provider binding در ماژول؛ برای تست `overrideProvider` | `NotificationService` |
| 2 | روش ارسال pickup | اجرای `ShippingStrategy` و `StrategiesModule.register([Pickup])` | `ShippingService` |
| 3 | فرمت پیام برای مشتری سوم | یک ماژول مصرف‌کننده‌ی `FormatterModule.register(options)` | `FormatterModule` و `FormatterService` |
| 4 | دستور length | `@CommandPlugin('length')` روی Provider در ماژول جدید، سپس import ماژول | `PluginRegistry` و Controller میزبان |
| 5 | مرحله‌ی افزودن پیشوند | اجرای `TextStage` با نام و اولویت یکتا و `PipelineModule.register([Stage])` | `PipelineService` |
| 6 | ارسال رسید | اجرای `OrderSubscriber` و `EventsModule.register([Receipt])` | `OrdersService` و EventBus |
| 7 | نقش reviewer و دسترسی review | Map نقش‌ها، `RbacModule.register(roles)` و `@RequirePermissions(['document:review'])` روی endpoint | `PermissionGuard` و `PermissionService` |
| 8 | Envelope نسخه ۲ روی مسیر جدید | `@Envelope('another.v2')` و اتصال Interceptor به کنترلر؛ برای خطای جدید Filter جدا | سرویس دامنه و Interceptor موجود |
| 9 | شناسه با محدودیت ۱۰ کاراکتر | `createIdentifierPipe({ separator: '_', maxLength: 10 })` و اتصال به پارامتر | Normalizer و Pipe Factory |
| 10 | مصرف‌کننده‌ی جدید با Transient identity | Provider جدید که `ConsumerIdentity` را inject می‌کند | Providerهای هویت |
| 11 | گزارش اختیاری دیگر | ماژول و سرویس جدید، اتصال از طریق LazyModuleLoader در میزبان | ماژول‌های eager موجود |
| 12 | API نسخه ۳ | Route جدید با `@Version('3')` و نگاشت پاسخ | نسخه‌های ۱ و ۲ و CatalogService |
| 13 | مجموعه tasks | `StoreModule.forFeature('tasks')` و `@InjectRepository('tasks')` | StoreEngine و ماژول‌های دیگر |
| 14 | Audit جدید با correlation ID | Provider جدید با `RequestContextService` و استفاده پس از middleware | Middleware و سرویس‌های قدیمی |

### نمونه افزودن Strategy

```typescript
@Injectable()
class Pickup implements ShippingStrategy {
  readonly name = 'pickup';
  quote() {
    return 0;
  }
}

// Composition root:
StrategiesModule.register([Pickup]);
```

سرویس قیمت‌گذاری و کنترلر تغییری نمی‌کنند.

### نمونه افزودن Plugin

```typescript
@Injectable()
@CommandPlugin('length')
class LengthPlugin implements CommandHandler {
  execute(input: string) {
    return String(input.length);
  }
}

@Module({ providers: [LengthPlugin] })
class LengthPluginModule {}

// فقط ماژول جدید را در imports اپلیکیشن ثبت کنید.
```

Plugin هنگام onModuleInit کشف می‌شود؛ نیاز به تغییر registry میزبان ندارد.

## مرزهای طراحی و محدودیت‌ها

- این پروژه **آموزشی** است؛ به‌صورت پیش‌فرض تمام قابلیت‌ها در یک اپلیکیشن اجرا می‌شوند. هر ماژول را می‌توان مستقل import یا تست کرد.
- RBAC فقط روی مسیرهای نمایشی و با credentialهای عمومی و ساختگی کار می‌کند. احراز هویت واقعی، JWT/Session، دیتابیس و مدیریت کاربران پیاده نشده‌اند؛ پروژه را به شکل فعلی به اینترنت عمومی Deploy نکنید.
- آداپترها و Repositoryها درون حافظه‌اند و داده‌ها با Restart از دست می‌روند. مقدار env با نام `DEMO_NOTIFICATION_TRANSPORT=console` آداپتر پیش‌نمایش console را انتخاب می‌کند؛ هیچ پیام واقعی ارسال نمی‌شود.
- EventBus درون‌پردازه‌ای است، همه‌ی handlerها را صدا می‌زند و نتیجه‌ی موفق/ناموفق را برمی‌گرداند. Outbox، صف پایدار، Retry و تضمین Delivery ندارد.
- MaskEmails فقط یک مثال ساده از Pipeline است، نه راهکار کامل حذف اطلاعات حساس.
- Pluginها باید Providerهای singleton باشند و در زمان bootstrap به‌شکل یکتا ثبت شوند. این مثال بارگذاری Plugin ناشناس یا hot reload در زمان اجرا ندارد.
- Lazy Loading به تعویق افتادن ساخت گراف DI ماژول است، نه Code Splitting. ماژول lazy کنترلر HTTP ندارد.
- `StoreModule.forRoot` فقط یک‌بار در Composition Root ثبت می‌شود. فقط root engine سراسری است و Repositoryهای نام‌دار به شکل feature-local قابل تزریق‌اند.
- Pipeهای شناسه عمداً ASCII هستند؛ این محدودیت برای تمرین normalize/validate در نظر گرفته شده است.
- E2E از Supertest استفاده می‌کند و برای اجرا نیازمند اجازه‌ی bind روی پورت محلی است. تست `src/extensibility/extensibility.spec.ts` برای راه‌اندازی کامل Nest بدون bind هم وجود دارد.

## فایل‌های مهم

- `src/extensibility/extensibility.module.ts`: Composition root برای تمام تمرین‌ها
- `src/configure-app.ts`: پیکربندی URI Versioning (مسیرهای قبلی version-neutral هستند)
- `test/extensibility.e2e-spec.ts`: سناریوهای HTTP، شامل ورودی نامعتبر و دسترسی غیرمجاز
- `src/extensibility/<challenge>/*.spec.ts`: تست مستقل نقطه‌ی توسعه

مستندات عمومی NestJS: https://docs.nestjs.com/
