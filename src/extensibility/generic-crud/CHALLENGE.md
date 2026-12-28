# Challenge 19 — Generic CRUD Module

## صورت سؤال

سیستمی طراحی کنید که تیم‌های مختلف بتوانند Resourceهایی با مدل‌های متفاوت (Book، Project، Task و غیره) ثبت کنند. با افزودن یک Resource باید پنج endpoint مستقل برای create، list، read، update و delete ایجاد شود؛ بدون نوشتن Controller، Service یا Repository تکراری و بدون تغییر Core.

شرایط ویژه:

- نوع داده از schema اعتبارسنجی Runtime استنتاج شود.
- هر Resource توکن DI، Storage و Route مستقل داشته باشد.
- فیلدهای مدیریت‌شده توسط سرور و فیلد ناشناخته از کاربر پذیرفته نشوند.
- PATCH ناقص باید با مدل کامل merge و مجدداً اعتبارسنجی شود.
- دو درخواست هم‌زمان با نسخه یکسان نباید هر دو موفق شوند.
- بتوان Repository مستقل و حتی async/request-scoped را با DI ثبت کرد.
- ثبت Resource تکراری باید در bootstrap خطا بدهد.

## معماری

```text
Feature module
  defineCrudResource(name, fields, invariant?)
  GenericCrudModule.forFeature(resource, repository?)
             |
  +----------+-------------------------+
  | Controller factory: route /name   |
  | Named DI token: CrudService:name  |
  | Named DI token: Repository:name   |
  +----------+-------------------------+
             |
      Generic CrudService
      parse / list / find / CAS mutation
             |
       CrudRepository<T>
             |
      Memory or async DB adapter
```

- `defineCrudResource()` یک Runtime schema با Field Codecهای قابل توسعه می‌سازد. `ResourceFields<typeof resource>` مدل TypeScript را از همان schema استنتاج می‌کند؛ بنابراین نیازی به تعریف DTO تکراری و cast در مصرف‌کننده نیست.
- Factory، کلاس Controller مجزایی با metadata و DI token مختص Resource می‌سازد. `CrudService<T>` مستقل از HTTP است.
- Providerهای نام‌دار (`crudServiceToken` و `crudRepositoryToken`) از collision داده جلوگیری می‌کنند. Registry مشترک و غیر-global در هر Nest container، ID تکراری را رد می‌کند؛ این registration حتی اگر Repository request-scoped باشد تنها یک بار انجام می‌شود.
- Default Repository در حافظه و per-resource است. Adapter سفارشی می‌تواند به ماژول زیرساختی خودش وابسته باشد و عملیات async انجام دهد.
- فیلدهای دامنه در `data` قرار می‌گیرند. `id`، `version`، `createdAt` و `updatedAt` توسط سرور ساخته می‌شوند. ورودی به Record سرور spread نمی‌شود؛ فقط فیلدهای schema بعد از parse پذیرفته می‌شوند.
- Field codec و invariant برای هر Resource جداست. invariant روی مدل کامل بعد از PATCH اجرا می‌شود.
- Repository با compare-and-set نسخه را **اتمیک** بررسی می‌کند. بررسی نسخه در Service به‌تنهایی کافی نیست، زیرا ممکن است دو درخواست قبل از update نسخه یکسانی را بخوانند.

## اضافه کردن یک Resource جدید

```typescript
export const taskResource = defineCrudResource('tasks', {
  title: textField(100),
  state: enumField(['todo', 'done']),
  estimatedMinutes: integerField(1, 1000),
});

export type Task = ResourceFields<typeof taskResource>;

@Module({
  imports: [GenericCrudModule.forFeature(taskResource)],
})
export class TasksModule {}
```

فقط TasksModule را به Composition Root اضافه کنید. پنج مسیر HTTP با prefix جدید تولید می‌شوند.

برای Adapter سفارشی:

```typescript
GenericCrudModule.forFeature(taskResource, {
  imports: [TaskStorageModule],
  repository: TaskRepository,
});
```

`TaskRepository` باید قرارداد `CrudRepository<Task>` را پیاده کند و می‌تواند سرویس‌های export شده از TaskStorageModule را inject کند. تست Resource سوم دقیقاً همین کار را با یک Repository async و request-scoped انجام می‌دهد؛ هیچ تغییر دیگری در Factory یا Service لازم نیست.

## نسخه و HTTP API

پاسخ create/read/patch دارای strong ETag عددی است. برای PATCH یا DELETE، کلاینت باید دقیقاً همان نسخه را در `If-Match` ارسال کند. ETag نسخه هر Resource در URL خودش تفسیر می‌شود.

| عملیات | مسیر | نتیجه |
|---|---|---|
| POST | `/extensibility/generic-crud/books` | 201 + Location + ETag |
| GET | `/extensibility/generic-crud/books?offset=0&limit=20` | صفحه نتایج |
| GET | `/extensibility/generic-crud/books/:id` | رکورد + ETag |
| PATCH | `/extensibility/generic-crud/books/:id` | رکورد به‌روزشده + ETag جدید |
| DELETE | `/extensibility/generic-crud/books/:id` | 204 |

برای projects همان مسیرها با schema مستقل ایجاد می‌شوند.

```bash
nvm use
npm run start:dev

BASE=http://127.0.0.1:3000/extensibility/generic-crud
curl -i -X POST "$BASE/books" -H 'Content-Type: application/json' \
  -d '{"title":"Patterns","author":"A. Writer","priceCents":1500,"published":true}'

curl "$BASE/books?offset=0&limit=10"

# id برگشتی را جایگزین کنید.
curl -i "$BASE/books/RECORD_ID"
curl -i -X PATCH "$BASE/books/RECORD_ID" -H 'Content-Type: application/json' \
  -H 'If-Match: "1"' -d '{"priceCents":1700}'

# همان نسخه دیگر معتبر نیست: 412 STALE_VERSION
curl -i -X PATCH "$BASE/books/RECORD_ID" -H 'Content-Type: application/json' \
  -H 'If-Match: "1"' -d '{"title":"stale update"}'

curl -i -X DELETE "$BASE/books/RECORD_ID" -H 'If-Match: "2"'

# قواعد متفاوت Resource دوم
curl -i -X POST "$BASE/projects" -H 'Content-Type: application/json' \
  -d '{"name":"Project","minSeats":3,"maxSeats":10,"status":"draft"}'
```

- 400: فیلد نامعتبر، فیلد مدیریت‌شده/ناشناخته، PATCH خالی، pagination نامعتبر یا If-Match با syntax نامعتبر.
- 404: رکورد وجود ندارد.
- 428: precondition برای mutation ارسال نشده است.
- 412: رکورد بعد از خواندن تغییر کرده است.

## بررسی

```bash
npm test -- --runInBand generic-crud
npm run test:e2e -- --runInBand test/generic-crud.e2e-spec.ts
```

تست‌ها Resource مستقل، افزودن Field Codec، Repository async با Scope جدا، type inference، جلوگیری از mass assignment، validation مدل merge‌شده، داده های detached، محدودیت صفحه و رقابت optimistic concurrency را بررسی می‌کنند.

## محدودیت‌های عمدی

این یک آزمایشگاه طراحی است، نه نشر عمومی CRUD بدون authorization. مسیرها احراز هویت/tenant restriction ندارند و سرور پروژه برای استفاده محلی است. فیلدهای تعریف‌شده در create اجباری‌اند؛ custom codec برای JSON value قابل اضافه کردن است. PATCH سطح اول داده را merge می‌کند، نه JSON Patch یا deep merge. فیلترهای پویا و specification در سؤال جداگانه اضافه می‌شوند.

دیتابیس persistent نصب نشده است. Adapter پیش‌فرض فقط برای یک process اتمیک است؛ برای SQL مثلاً UPDATE/DELETE conditional با id و version و check تعداد row ضروری است. pagination با offset و ترتیب درج است و برای داده‌های در حال تغییر snapshot پایدار تضمین نمی‌کند. اگر Repository واقعی است، باید Snapshotهای detached برگرداند و عملیات CAS را در storage تضمین کند.

ETag فقط شکل عددی strong و تکی را برای mutation می‌پذیرد؛ wildcard، weak ETag، چند precondition و caching semantics کامل HTTP هدف این تمرین نیستند.
