/* Innovation City performance dashboard: SAMPLE DATA ONLY.
   Every figure here is made up for the demo. Swap these arrays for real
   exports (Google Ads, Meta, LinkedIn, TikTok, GA4, Search Console,
   Salesforce) when the dashboard goes live. */
window.IC = (() => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June'];
  const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  const YEAR = 2027;
  const PLAN = 62000;

  // Year to date, the spine of the whole dashboard (from Salesforce and ad platforms)
  const ytd = {
    spend: [60000, 59900, 60000, 60000, 60100, 60000],
    leads: [347, 358, 380, 401, 430, 453],
    qual: [104, 115, 132, 148, 169, 189],
    opps: [28, 31, 37, 45, 54, 61],
    lic: [8, 9, 12, 15, 20, 22],
  };

  // June base per platform. Other months are scaled from these.
  const platforms = [
    { p: 'Google', spend: 23000, impr: 39000, ctr: 6.2, leads: 153, q: 52, opps: 29, lic: 10 },
    { p: 'Instagram', spend: 8000, impr: 184000, ctr: 1.4, leads: 91, q: 34, opps: 8, lic: 2 },
    { p: 'LinkedIn', spend: 12000, impr: 84000, ctr: 0.68, leads: 46, q: 63, opps: 12, lic: 5 },
    { p: 'Facebook', spend: 5500, impr: 136000, ctr: 1.5, leads: 65, q: 31, opps: 5, lic: 2 },
    { p: 'TikTok', spend: 4000, impr: 202000, ctr: 1.1, leads: 49, q: 22, opps: 2, lic: 1 },
    { p: 'YouTube', spend: 3500, impr: 243000, ctr: 0.6, leads: 25, q: 32, opps: 2, lic: 1 },
    { p: 'X', spend: 1500, impr: 63000, ctr: 0.7, leads: 8, q: 25, opps: 0, lic: 0 },
    { p: 'ChatGPT Ads', spend: 2500, impr: 11000, ctr: 2.1, leads: 16, q: 50, opps: 3, lic: 1 },
  ];

  // KPI trend specs: January value, June value, and June's change against May.
  // February to April sit between, so every month has a believable story.
  const spec = {
    impr: [905000, 962000, -0.03], ctr: [1.02, 1.243, 0.01], freq: [2.6, 2.1, -0.06],
    tfc: [5.2, 1.4, -0.33],
    reach: [1210000, 1880000, 0.09], followers: [33200, 45400, 0.06], eng: [2.8, 3.7, 0.07],
    views: [520000, 890000, 0.11], hook: [30, 39, 0.06], end: [16, 23, 0.08], saves: [880, 1840, 0.14],
    visits: [6900, 11800, 0.11], oleads: [52, 104, 0.13], top10: [70, 121, 0.13], top3: [12, 37, 0.09],
    simpr: [248000, 415000, 0.11], sctr: [2.6, 3.4, 0.07], domains: [241, 318, 0.06], ai: [17, 34, 0.13],
    conv: [3.1, 4.9, 0.07], comp: [15, 21, 0.02], bounce: [58, 44, -0.07], top: [62, 94, 0.09],
    mconv: [2.4, 4.4, 0.1], load: [3.4, 2.1, -0.13],
    matched: [81, 98, 0.05], utm: [86, 99, 0.07], emq: [6.4, 8.7, 0.07], offline: [84, 250, 0.17],
    gap: [14, 3, -0.46], urgent: [3.6, 2.1, -0.12],
  };
  const series = {};
  for (const [k, [jan, jun, d]] of Object.entries(spec)) {
    const may = jun / (1 + d);
    const s = [jan];
    for (let i = 1; i <= 3; i++) s.push(jan * Math.pow(may / jan, i / 4) * (1 + (i % 2 ? 0.012 : -0.01)));
    s.push(may, jun);
    series[k] = s;
  }

  const keywords = [
    { k: 'innovation city rak', clicks: 420, ctr: 24.0, cpl: 48, qs: 10 },
    { k: 'ai company licence uae', clicks: 260, ctr: 9.5, cpl: 138, qs: 8 },
    { k: 'free zone company setup', clicks: 330, ctr: 6.1, cpl: 196, qs: 7 },
    { k: 'tech licence ras al khaimah', clicks: 170, ctr: 11.0, cpl: 120, qs: 9 },
    { k: 'تأسيس شركة منطقة حرة', ar: 'free zone company setup', clicks: 240, ctr: 8.5, cpl: 142, qs: 8 },
  ];
  const audiences = [
    { a: 'Search intent', share: 38, cpl: 150, q: 52 },
    { a: 'Retargeting', share: 17, cpl: 82, q: 55 },
    { a: 'Lookalike of licence holders', share: 20, cpl: 118, q: 46 },
    { a: 'Custom lists from Salesforce', share: 10, cpl: 110, q: 53 },
    { a: 'Interest and job title', share: 15, cpl: 205, q: 27 },
  ];
  const creatives = [
    { c: 'Licence in minutes', f: 'Video', l: 'English', hook: 42, ctr: 2.1, cpl: 79 },
    { c: 'قصة مؤسس', ar: 'A founder\'s story', f: 'Video', l: 'Arabic', hook: 44, ctr: 2.2, cpl: 82 },
    { c: 'Where AI companies start', f: 'Static', l: 'English', hook: null, ctr: 1.6, cpl: 104 },
    { c: 'Founder day one', f: 'Video', l: 'English', hook: 35, ctr: 1.5, cpl: 112 },
    { c: 'ابدأ شركتك اليوم', ar: 'Start your company today', f: 'Static', l: 'Arabic', hook: null, ctr: 1.8, cpl: 96 },
  ];
  const abtests = [
    { t: 'Founder video or product video', w: 'Founder', ch: '-24%' },
    { t: 'Price in headline or not', w: 'Price', ch: '-17%' },
    { t: 'Arabic voice or subtitles', w: 'Voice', ch: '-21%' },
    { t: 'Lookalike 1% or 3%', w: 'Running', ch: 'Too early' },
  ];
  const disq = [['Outside target sector', 45], ['No budget', 36], ['Wrong contact details', 24], ['Job seeker', 17], ['Duplicate', 10]];
  const feedback = [
    ['"Good fit, wrong timing"', 'Added a 90-day follow-up audience.'],
    ['"They wanted a job"', 'Excluded job-seeker searches on Google and Meta.'],
    ['"Number doesn\'t work"', 'Added phone checks to the lead form.'],
  ];
  const delivered = [['Ad creatives', '5 of 5'], ['Short videos', '12 of 12'], ['Video shoots', '2 of 2'], ['Next content calendar', 'Approved']];
  const social = [
    { p: 'Instagram', f: 9800, r: 520000, e: 4.6, c: 2631 },
    { p: 'LinkedIn', f: 18900, r: 210000, e: 4.1, c: 947 },
    { p: 'TikTok', f: 5200, r: 610000, e: 6.1, c: 4093 },
    { p: 'Facebook', f: 5900, r: 240000, e: 1.7, c: 449 },
    { p: 'YouTube', f: 1700, r: 205000, e: 3.0, c: 677 },
    { p: 'X', f: 3900, r: 95000, e: 1.3, c: 136 },
  ];
  // Share of viewers still watching, January then June
  const lang = [
    ['Watched 3 seconds', [31, 43], [34, 36]],
    ['Watched to the end', [17, 26], [18, 20]],
  ];
  const videos = [
    { v: 'قصة مؤسس', ar: 'A founder\'s story', l: 'Arabic', views: 128000, hook: 44, leads: 31 },
    { v: 'Licence in minutes', l: 'English', views: 119000, hook: 42, leads: 28 },
    { v: 'Founder day one', l: 'English', views: 74000, hook: 35, leads: 17 },
    { v: 'ثلاث خطوات', ar: 'Three steps', l: 'Arabic', views: 61000, hook: 38, leads: 14 },
  ];
  const kwpos = [
    { k: 'ai free zone uae', s: 1300, jan: 9, jun: 2 },
    { k: 'web3 licence uae', s: 880, jan: 14, jun: 4 },
    { k: 'free zone company setup rak', s: 2400, jan: 22, jun: 7 },
    { k: 'tech startup licence uae', s: 720, jan: 18, jun: 5 },
    { k: 'gaming company licence uae', s: 390, jan: 11, jun: 3 },
    { k: 'شركة ذكاء اصطناعي الإمارات', ar: 'AI company UAE', s: 590, jan: 26, jun: 8 },
  ];
  const tech = [
    // check, Jan, Jun, target, unit, lower is better
    ['Largest paint', 3.4, 2.1, 2.5, ' s'],
    ['Response to taps', 290, 160, 200, ' ms'],
    ['Layout shift', 0.14, 0.05, 0.10, ''],
    ['Pages indexed', 88, 97, 95, '%', true],
  ];
  const blog = [
    { a: 'How to license an AI company in the UAE', v: 1900, t: '3:25', l: 17 },
    { a: 'Free zone or mainland for tech founders', v: 1350, t: '2:50', l: 11 },
    { a: 'كيف تبدأ شركة تقنية في رأس الخيمة', ar: 'How to start a tech company in Ras Al Khaimah', v: 980, t: '3:10', l: 9 },
  ];
  const offpage = [['Citations fixed', 8], ['New links earned', 24], ['Harmful links removed', 3]];
  const pages = [
    { u: '/ai-company-licence', v: 3100, c: 5.5, cpl: 108, b: 39 },
    { u: '/start-in-minutes', v: 2700, c: 4.9, cpl: 114, b: 42 },
    { u: '/ar/ai-licence', v: 1900, c: 5.1, cpl: 112, b: 41 },
    { u: '/web3-licence', v: 1500, c: 3.4, cpl: 161, b: 51 },
  ];
  const pagetests = [
    { t: 'Form length', b: '4 fields, was 7', ch: '+31%', s: 'Live' },
    { t: 'Headline', b: 'Time to licence', ch: '+18%', s: 'Live' },
    { t: 'WhatsApp button', b: 'Shown on mobile', ch: '+12%', s: 'Live' },
    { t: 'Pricing table', b: 'Above the form', ch: 'Too early', s: 'Running' },
  ];
  const journeys = [['Search ad, licence page, form', 41], ['Video ad, retargeting ad, form', 26], ['Blog article, pricing, form', 12], ['Every other route', 21]];
  const tracking = ['GA4 and GTM', 'Google Ads', 'Meta Pixel and Conversions API', 'LinkedIn', 'TikTok', 'YouTube', 'X', 'ChatGPT Ads'];
  const sla = [['Urgent campaign request', 'urgent', 4, 'hrs'], ['Ad creative', 2.4, 3, 'days'], ['Short video', 4.3, 5, 'days'], ['Amends', 0.8, 1, 'days']];
  const nextSteps = [
    ['Move budget to Google', 'It brings in opportunities at the lowest cost.'],
    ['Tighten TikTok audiences', 'Leads are cheap, but only 22% qualify.'],
    ['Shorten the lead form', 'More than half of the people who see it never start it.'],
  ];

  return { MONTHS, SHORT, YEAR, PLAN, ytd, platforms, series, keywords, audiences, creatives, abtests, disq, feedback, delivered, social, lang, videos, kwpos, tech, blog, offpage, pages, pagetests, journeys, tracking, sla, nextSteps };
})();
