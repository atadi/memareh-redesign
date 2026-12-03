// Permanent, public-facing redirects shared by next.config.ts and tests.
// This module has NO imports so Next.js can transpile it into next.config.ts.

export interface PublicRedirect {
  source: string
  destination: string
  permanent: boolean
}

export function buildPublicRedirects(): PublicRedirect[] {
  return [
    // Legacy static alias of the homepage. Never render a duplicate home page.
    { source: '/index.html', destination: '/', permanent: true },
    // Old article slug replaced by the live Moshirieh article. The replacement
    // record previously declared this exact slug as its canonical URL, so the
    // semantic mapping is unambiguous.
    {
      source:
        '/articles/brghkarbrghkar-mshirih-aazam-fvri-brghkar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
      destination: '/articles/barghkar-moshiriyeh-tehran-ezaam-fori-raf-etesali',
      permanent: true,
    },
    //
    // Verified historical article URL recovery (2026-12 read-only audit).
    //
    // Every source below was a genuine former URL of the destination article:
    // identity was established against the legacy_articles archive (same
    // article UUID), the 2026-11-24 canonical_url snapshot, or content-verified
    // successor equivalence. Each source currently returns 404 while Google
    // still indexes or has already crawled it; each destination is a live,
    // self-canonical, indexable article that must not be renamed or moved.
    //
    // برقکار صادقیه تهران — legacy slug of the same article record.
    {
      source:
        '/articles/brghkar-sadghih-thran-aazam-fvri-zir-dghighh-bhsvrt-shbanhrvzi',
      destination:
        '/articles/barghkar-sadeghiyeh-tehran-ezaam-fori-shabane-roozi',
      permanent: true,
    },
    // برقکار یوسف آباد تهران — legacy slug of the same article record.
    {
      source:
        '/articles/aazam-fvri-brghkarivsf-abad-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
      destination:
        '/articles/barghkar-yousef-abad-tehran-raf-etesali-fori',
      permanent: true,
    },
    // برقکار بازار تهران — legacy slug of the same article record.
    {
      source:
        '/articles/aazam-fvri-brghkarmhlh-bazar-rfa-atsali-brgh-khrabi-tlfn-nsbiat-brghkari',
      destination:
        '/articles/barghkar-bazaar-tehran-ezaam-be-mahdoude-bazaar',
      permanent: true,
    },
    // نصب و تعویض پریز و کلید — pre-rename slug of the same article record.
    {
      source: '/articles/nasb-taviz-priz-kelid-bargh',
      destination: '/articles/nasb-taviz-priz-va-kilid-bargh-tehran',
      permanent: true,
    },
    // برقکار فوری تهران — pre-rename slug of the same article record.
    {
      source: '/articles/brghkarfori',
      destination: '/articles/brghkar-fori-tehran',
      permanent: true,
    },
    // برقکار اقدسیه تهران — legacy slug of the same article record.
    {
      source:
        '/articles/brghkar-aazam-fvri-brghkaraghdsih-rfa-atsali-brghkhrabi-tlfn-mhlh-aghdsihnsbiatbrghkarimntghh-aghdsih',
      destination:
        '/articles/barghkar-aghdasiyeh-tehran-raf-etesali-ezaam-fori',
      permanent: true,
    },
    // نصب و تعمیر لوستر — pre-rename slug of the same article record.
    {
      source: '/articles/nasb-tamir-luster',
      destination: '/articles/nasb-tamir-luster-tehran',
      permanent: true,
    },
    // برقکار ونک تهران — pre-rename slug of the same article record.
    {
      source: '/articles/barghkar-vanak-molasadra',
      destination: '/articles/barghkar-vanak-tehran',
      permanent: true,
    },
    // برقکار کیانشهر تهران — legacy slug of the content-verified successor
    // article (the legacy slug's "tlfn" segment does not reflect its content,
    // which is electrical dispatch in Kianshahr).
    {
      source:
        '/articles/rfa-atsali-tlfn-v-rvshhai-aibiabi-kht-tlfn-sabt-kianshhr',
      destination: '/articles/brghkar-kianshhr',
      permanent: true,
    },
    // برقکار پیروزی تهران — pre-recreation slug of the same article lineage.
    {
      source:
        '/articles/barghkar-piroozi-tehran-khadamat-bargh-ezaam-be-mahal',
      destination:
        '/articles/rfa-atsali-brgh-v-aazam-fvri-brghkar-pirvzi',
      permanent: true,
    },
  ]
}
