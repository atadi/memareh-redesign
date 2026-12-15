import type { Metadata } from 'next'
import { ConsentPreferenceControl } from '@/components/ConsentBanner'
import { getSiteUrl } from '@/lib/config'
import { buildPrivacyMetadata } from '@/lib/seo'
import { SITE_PHONE_DISPLAY, SITE_TEL_HREF, SITE_WHATSAPP_HREF } from '@/lib/site'

// Customer-facing Persian privacy policy (approved text from the supervising
// architect). Presentation, metadata and contact destinations follow the
// existing public website conventions; no internal draft or technical content.

export const metadata: Metadata = buildPrivacyMetadata(getSiteUrl())

export default function PrivacyPage() {
  return (
    <main className="container mx-auto max-w-3xl px-4 py-10" dir="rtl">
      <h1 className="mb-6 text-2xl font-bold text-gray-900 dark:text-gray-50">
        سیاست حریم خصوصی گروه معماره
      </h1>

      <div className="space-y-8 text-sm leading-8 text-gray-700 dark:text-gray-200">
        <p>
          گروه معماره به حریم خصوصی کاربران و مشتریان خود اهمیت می‌دهد. در این صفحه
          توضیح می‌دهیم که هنگام استفاده از وب‌سایت معماره چه اطلاعاتی ممکن است
          جمع‌آوری شود، این اطلاعات با چه هدفی مورد استفاده قرار می‌گیرد و چگونه
          می‌توانید تنظیمات حریم خصوصی خود را مدیریت کنید.
        </p>

        <section aria-labelledby="about-memareh">
          <h2 id="about-memareh" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۱. درباره گروه معماره
          </h2>
          <p>
            گروه معماره (Memareh Group) یک کسب‌وکار مستقل در زمینه ارائه خدمات نصب،
            تعمیر، عیب‌یابی و نگهداری تجهیزات و تأسیسات برق ساختمان در تهران است.
          </p>
          <p>خدمات گروه معماره به‌صورت اعزام تکنسین به محل مشتری ارائه می‌شود.</p>
          <p>
            این سیاست حریم خصوصی مربوط به استفاده از وب‌سایت رسمی گروه معماره به نشانی
            <span dir="ltr" className="mx-1">www.memareh.com</span>
            و تعاملات مرتبط با آن است.
          </p>
        </section>

        <section aria-labelledby="site-information">
          <h2 id="site-information" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۲. اطلاعات مورد استفاده در وب‌سایت
          </h2>
          <p>
            هنگام بازدید از وب‌سایت، در صورت پذیرش ابزارهای تحلیل بازدید توسط شما، ممکن است
            اطلاعاتی از جمله موارد زیر برای بررسی عملکرد وب‌سایت جمع‌آوری شود:
          </p>
          <ul className="list-disc space-y-1 pe-5">
            <li>صفحات بازدیدشده؛</li>
            <li>نوع کلی دستگاه مورد استفاده، مانند تلفن همراه یا رایانه؛</li>
            <li>کشور یا منطقه جغرافیایی کلی بازدید؛</li>
            <li>نحوه ورود به وب‌سایت، مانند موتورهای جست‌وجو؛</li>
            <li>تعامل با مطالب و بخش‌های مختلف وب‌سایت؛</li>
            <li>کلیک بر پیوندهای تماس تلفنی و ارتباط از طریق واتساپ.</li>
          </ul>
          <p>
            هدف از جمع‌آوری این اطلاعات، شناخت بهتر نیازهای کاربران، بهبود کیفیت مطالب،
            بهینه‌سازی عملکرد وب‌سایت و تسهیل دسترسی به خدمات گروه معماره است.
          </p>
        </section>

        <section aria-labelledby="analytics-tools">
          <h2 id="analytics-tools" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۳. ابزارهای تحلیل بازدید
          </h2>
          <p>گروه معماره برای بررسی عملکرد و میزان استفاده از وب‌سایت از ابزارهای زیر استفاده می‌کند:</p>
          <p>
            <strong>Google Analytics:</strong> برای تحلیل بازدید صفحات، نحوه ورود کاربران به
            وب‌سایت و بررسی تعاملات آنان با بخش‌های مختلف سایت.
          </p>
          <p>
            <strong>Vercel Analytics:</strong> برای بررسی میزان بازدید و عملکرد کلی وب‌سایت.
          </p>
          <p>ابزارهای اختیاری تحلیل بازدید تنها پس از پذیرش شما فعال می‌شوند.</p>
          <p>
            اطلاعات مربوط به این ابزارها ممکن است توسط ارائه‌دهندگان خدمات مذکور و مطابق
            با سیاست‌های حریم خصوصی آن‌ها پردازش شود.
          </p>
          <p>
            قابلیت‌های شخصی‌سازی تبلیغات و Google Signals در تنظیمات فعلی گروه معماره
            غیرفعال هستند.
          </p>
        </section>

        <section aria-labelledby="consent">
          <h2 id="consent" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۴. رضایت شما برای استفاده از ابزارهای تحلیل
          </h2>
          <p>استفاده از ابزارهای تحلیل بازدید اختیاری است.</p>
          <p>
            هنگام مراجعه به وب‌سایت، می‌توانید استفاده از این ابزارها را بپذیرید یا رد
            کنید. در صورت عدم پذیرش، ابزارهای اختیاری تحلیل بازدید فعال نخواهند شد.
          </p>
          <p>رد ابزارهای تحلیل هیچ محدودیتی در موارد زیر ایجاد نمی‌کند:</p>
          <ul className="list-disc space-y-1 pe-5">
            <li>دسترسی به صفحات و مطالب وب‌سایت؛</li>
            <li>مشاهده خدمات گروه معماره؛</li>
            <li>تماس تلفنی با گروه معماره؛</li>
            <li>ارتباط از طریق واتساپ؛</li>
            <li>درخواست دریافت خدمات.</li>
          </ul>
          <p>ترجیح شما در مرورگر ذخیره می‌شود تا در بازدیدهای بعدی نیازی به انتخاب مجدد نباشد.</p>
        </section>

        <section aria-labelledby="browser-storage">
          <h2 id="browser-storage" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۵. کوکی‌ها و ذخیره اطلاعات در مرورگر
          </h2>
          <p>
            وب‌سایت و ابزارهای تحلیل بازدید ممکن است از کوکی‌ها یا قابلیت‌های ذخیره
            اطلاعات در مرورگر برای انجام وظایف خود استفاده کنند.
          </p>
          <p>ترجیح شما درباره پذیرش یا رد ابزارهای تحلیل نیز در مرورگر ذخیره می‌شود.</p>
          <p>می‌توانید در هر زمان از طریق تنظیمات مرورگر، اطلاعات ذخیره‌شده را مدیریت یا پاک کنید.</p>
          <p>
            همچنین می‌توانید بدون نیاز به تغییر تنظیمات مرورگر، از بخش مدیریت ترجیحات
            حریم خصوصی در همین صفحه، انتخاب خود را تغییر دهید.
          </p>
        </section>

        <section aria-labelledby="contact-measurement">
          <h2 id="contact-measurement" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۶. اندازه‌گیری تعاملات تماس
          </h2>
          <p>
            در صورت پذیرش ابزارهای تحلیل بازدید، ممکن است کلیک شما بر دکمه‌ها و پیوندهای
            تماس تلفنی یا واتساپ برای بررسی میزان استفاده از این راه‌های ارتباطی ثبت شود.
          </p>
          <p>
            این اندازه‌گیری شامل اطلاعاتی مانند نوع راه ارتباطی و صفحه‌ای است که تعامل
            در آن انجام شده است.
          </p>
          <p>
            نام، شماره تلفن شخصی، محتوای مکالمات و متن پیام‌های شما به‌عنوان اطلاعات
            سفارشی این تعاملات برای ابزارهای تحلیل بازدید ارسال نمی‌شود.
          </p>
          <p>
            ثبت کلیک بر یک پیوند تماس به معنای برقراری تماس تلفنی، ارسال پیام، ثبت سفارش
            یا دریافت خدمات نیست.
          </p>
        </section>

        <section aria-labelledby="phone-whatsapp">
          <h2 id="phone-whatsapp" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۷. ارتباط تلفنی و واتساپ
          </h2>
          <p>
            در صورت تماس تلفنی یا ارسال پیام از طریق واتساپ، ممکن است اطلاعاتی مانند شماره تماس،
            نام، محتوای پیام، نشانی محل دریافت خدمات و توضیحات مربوط به درخواست شما در
            اختیار گروه معماره قرار گیرد.
          </p>
          <p>
            این اطلاعات برای پاسخ‌گویی به درخواست‌ها، هماهنگی دریافت خدمات و ارتباط با
            مشتری مورد استفاده قرار می‌گیرد.
          </p>
          <p>ارتباط از طریق واتساپ تابع شرایط و سیاست‌های حریم خصوصی این سرویس نیز خواهد بود.</p>
          <p>برای برقراری تماس یا ارسال پیام، پذیرش ابزارهای تحلیل بازدید ضروری نیست.</p>
        </section>

        <section aria-labelledby="retention">
          <h2 id="retention" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۸. نگهداری اطلاعات
          </h2>
          <p>مدت نگهداری اطلاعات به نوع اطلاعات، هدف جمع‌آوری آن‌ها و تنظیمات خدمات مورد استفاده بستگی دارد.</p>
          <p>
            داده‌های تحلیل بازدید مطابق با تنظیمات و سیاست‌های نگهداری اطلاعات
            ارائه‌دهندگان این خدمات مدیریت می‌شوند.
          </p>
          <p>
            برای کسب اطلاعات بیشتر درباره سوابق ارتباطی یا اطلاعات مربوط به درخواست خدمات خود،
            می‌توانید مستقیماً با گروه معماره تماس بگیرید.
          </p>
        </section>

        <section aria-labelledby="preferences">
          <h2 id="preferences" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۹. مدیریت ترجیحات حریم خصوصی
          </h2>
          <p>می‌توانید در هر زمان انتخاب خود را درباره استفاده از ابزارهای تحلیل بازدید تغییر دهید.</p>
          <p>
            پس از رد یا لغو پذیرش، جمع‌آوری رویدادهای تحلیلی جدید از طریق ابزارهای
            اختیاری وب‌سایت متوقف خواهد شد.
          </p>
          <p>تغییر ترجیحات به‌معنای حذف خودکار اطلاعاتی که پیش از آن ثبت یا ارسال شده‌اند نیست.</p>
          <p className="font-bold text-gray-900 dark:text-gray-50">مدیریت ترجیحات حریم خصوصی</p>
          <ConsentPreferenceControl />
        </section>

        <section aria-labelledby="policy-changes">
          <h2 id="policy-changes" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۱۰. تغییرات سیاست حریم خصوصی
          </h2>
          <p>
            ممکن است این سیاست متناسب با تغییرات خدمات، امکانات وب‌سایت یا شیوه استفاده
            از ابزارهای تحلیل بازدید به‌روزرسانی شود.
          </p>
          <p>نسخه به‌روز سیاست حریم خصوصی همواره از طریق همین صفحه قابل دسترسی خواهد بود.</p>
        </section>

        <section aria-labelledby="contact-us">
          <h2 id="contact-us" className="mb-2 text-lg font-bold text-gray-900 dark:text-gray-50">
            ۱۱. تماس با گروه معماره
          </h2>
          <p>
            در صورت داشتن هرگونه پرسش درباره حریم خصوصی، اطلاعات مربوط به خود یا نحوه استفاده
            از ابزارهای تحلیل بازدید، می‌توانید از طریق راه‌های ارتباطی زیر با گروه
            معماره تماس بگیرید:
          </p>
          <ul className="list-none space-y-1">
            <li><strong>نام کسب‌وکار:</strong> گروه معماره (Memareh Group)</li>
            <li>
              <strong>شماره تماس:</strong>{' '}
              <a
                href={SITE_TEL_HREF}
                dir="ltr"
                className="text-blue-700 underline underline-offset-4 hover:text-blue-900 dark:text-blue-300"
              >
                {SITE_PHONE_DISPLAY}
              </a>
            </li>
            <li>
              <strong>واتساپ:</strong>{' '}
              <a
                href={SITE_WHATSAPP_HREF}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="text-blue-700 underline underline-offset-4 hover:text-blue-900 dark:text-blue-300"
              >
                {SITE_PHONE_DISPLAY}
              </a>
            </li>
            <li><strong>وب‌سایت:</strong> <span dir="ltr">www.memareh.com</span></li>
          </ul>
          <p>
            گروه معماره خدمات خود را به‌صورت اعزام تکنسین به محل مشتریان در تهران ارائه
            می‌دهد.
          </p>
        </section>
      </div>
    </main>
  )
}
