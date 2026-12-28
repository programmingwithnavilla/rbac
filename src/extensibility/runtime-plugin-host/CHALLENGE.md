# Challenge 18 — Runtime Plugin Architecture

## صورت سؤال

یک سیستم Report Export طراحی کنید که فرمت‌های خروجی مختلف را با Plugin پیاده‌سازی کند. تیم‌های مختلف باید بتوانند Plugin جدید را در ماژول خودشان اضافه کنند، بدون اینکه Host، Controller یا Registry موجود را تغییر دهند.

علاوه بر کشف در startup، اپراتور باید بتواند Plugin ثبت‌شده را در runtime فعال و غیرفعال کند. وقتی disable شروع شد:

- درخواست جدید به همان Plugin پذیرفته نشود.
- درخواست‌های قبلاً پذیرفته‌شده کامل شوند.
- پس از پایان آخرین درخواست، منابع Plugin آزاد شوند.
- Pluginهای دیگر همچنان کار کنند.
- اگر دو درخواست هم‌زمان enable یا disable برسند، hook فقط یک‌بار اجرا شود.
- خطای activation یا cleanup باعث فعال ماندن یک Plugin ناقص نشود.
- اطلاعات خصوصی خطا به HTTP client نشت نکند.

## معماری و Extension Point

```text
Feature modules (private singleton providers)
         @RuntimeReportPlugin(id)
                   |
          Nest DiscoveryService
                   |
        +-----------------------+
        |  RuntimePluginHost    |
        |  registry + lifecycle |
        |  invocation leases    |
        +-----------------------+
           |                |
      JSON exporter     Text exporter
```

خود Pluginها constructor injection معمولی دارند و به Host وابسته نیستند. Host در startup با `DiscoveryService` metadata و قرارداد Providerها را بررسی می‌کند. ID تکراری، Scope نامعتبر و Implementation نامعتبر باعث شکست startup می‌شوند. هیچ registry دستی برای اضافه کردن فرمت جدید وجود ندارد.

### ماشین حالت

```text
disabled -- enable --> enabling -- success --> active
                          |                      |
                          | failure              | disable (close gate)
                          v                      v
                        failed <-- failure -- draining
                          |                      |
                          +--- retry disable ----+
                                                 |
                                      all renders finish
                                      deactivate success
                                                 v
                                              disabled
```

`active` تنها حالتی است که render جدید پذیرفته می‌شود. در یک process جاوااسکریپت، بررسی state و افزایش inFlight بدون await انجام می‌شود. disable نیز پیش از await حالت را draining می‌گذارد؛ بنابراین بعد از تغییر state هیچ render جدیدی وارد نمی‌شود. hook آزادسازی منابع بعد از صفر شدن inFlight اجرا می‌شود. درخواست‌های هم‌نوع هم‌زمان یک transition مشترک دارند. فرمان متضاد در حین transition خطای 409 می‌دهد.

اگر activation بخشی از منابع را باز کرده و سپس fail شود، Plugin در حالت failed قرنطینه می‌شود. اپراتور باید disable موفق اجرا کند تا دوباره امکان enable داشته باشد. `deactivate()` باید idempotent و مناسب پاکسازی activation ناقص باشد.

## اضافه کردن Plugin جدید

```typescript
@Injectable()
@RuntimeReportPlugin('uppercase')
class UppercaseReportPlugin implements ReportPlugin {
  activate() {}
  deactivate() {}

  render(report: ReportInput): ReportArtifact {
    return {
      mediaType: 'text/plain',
      body: report.title.toUpperCase(),
    };
  }
}

@Module({ providers: [UppercaseReportPlugin] })
class UppercaseReportPluginModule {}
```

ماژول جدید را به Composition Root اضافه کنید (نیازی به export کردن Concrete Provider نیست). سپس می‌توان آن را با API فعال کرد. هیچ فایل Host یا Controller تغییر نمی‌کند. تست `ControlledPlugin` همین مسیر را با Provider واقعی از یک ماژول مستقل نشان می‌دهد.

## آزمایش دستی

```bash
nvm use
npm run start:dev

BASE=http://127.0.0.1:3000/extensibility/runtime-plugins
curl "$BASE"

# Activate an installed plugin.
curl -X POST "$BASE/text/enable"

# Render using the active plugin.
curl -X POST "$BASE/text/render" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Daily report","entries":[{"label":"Count","value":"42"}]}'

# Open the drain gate, wait for running renders, then release resources.
curl -X POST "$BASE/text/disable"

# Disabled plugin returns 409 PLUGIN_UNAVAILABLE.
curl -i -X POST "$BASE/text/render" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Daily report","entries":[]}'

# Re-enable without restart.
curl -X POST "$BASE/text/enable"
curl "$BASE/text"
```

## معیار بررسی

- تکرار enable و disable یک نتیجه idempotent دارد.
- تست‌های concurrency از latch به‌جای sleep استفاده می‌کنند.
- دو render هم‌زمان قبل از disable کامل می‌شوند؛ render سوم رد می‌شود.
- cleanup ناموفق state را failed می‌کند و retry cleanup ممکن است.
- شکست render شمارنده inFlight را حتی در exception آزاد می‌کند.
- shutdown برنامه gate را می‌بندد و Pluginهای فعال را drain می‌کند.
- Provider جدید بدون تغییر Host در bootstrap کشف می‌شود.

```bash
npm test -- --runInBand runtime-plugin-host
npm run test:e2e -- --runInBand test/runtime-plugin-host.e2e-spec.ts
```

## محدودیت‌های عمدی

این یک Host منطقی runtime برای Pluginهای **مورداعتماد و از قبل نصب‌شده** است. کلاس‌ها و DI graph در bootstrap ساخته می‌شوند؛ Nest Module یا route جدید در runtime hot-unload/hot-install نمی‌شود. Providerهای request-scoped و transient برای مدیریت منابع process-wide این قرارداد قابل قبول نیستند. کنترل سازگاری نسخه‌ها و dependency negotiation چالش مستقل بعدی است.

وضعیت Pluginها در حافظه و در یک process قرار دارد؛ هماهنگی چند Replica و persistence خارج از این تمرین است. drain به‌عمد عملیات قبلی را لغو نمی‌کند: تا زمانی که render یا hook پایان نیابد disable منتظر می‌ماند. یک Plugin معیوب که هرگز Promise خود را settle نمی‌کند می‌تواند drain/shutdown را معطل کند؛ اضافه کردن deadline و سیاست cancellation باید با توجه به semantics عملیات Plugin طراحی شود، نه با force-unload ناامن.

این API مدیریتی صرفاً برای آزمایش محلی است و احراز هویت مدیریتی واقعی ندارد. در production باید دسترسی operator و audit اعمال شود. داده‌ها نمونه و خروجی‌ها JSON/Text هستند.
