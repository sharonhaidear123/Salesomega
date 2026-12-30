// Rule data. Edit here; no code change needed. `src:null` = drafted from general legal knowledge, not checked against a live source.
(function (root) {
  const RBI = 'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=10395';
  const EU = {
    law: 'EU customs and VAT rules', vat: null,
    ack: [
      ['eu-low', 'Parcels from outside the EU up to EUR 150 have carried a flat EUR 3 customs duty per item since 1 July 2026. Import VAT applies as well.', 'https://www.importexportrules.com/de-minimis/', 'import'],
      ['eu-trader', 'A member trading as a business must meet EU product-safety and consumer-withdrawal rules.', null, 'any'],
    ],
  };
  const RULES = {
    photoMaxBytes: 300000, // every stored photo is smaller than this (300 KB). The page shrinks photos to fit; the server refuses larger ones.
    reviewed: '2026-12-30', maxAgeDays: 90,
    // Fixed reference rate for estimates and the Industries page. Live quotes use the hourly rate instead.
    inrPerUsd: 93.63, rateDate: '2026-12-30',
    // Launch switch: only these countries can join or trade. Add codes from `countries` below to open more.
    open: ['IN'],
    // Pilot city: only PIN codes starting with these digits can join. Set `city: null` to open all of India.
    conceptPage: false, // the public /concept page. Set to true after the pilot, once its results are worth showing.
    city: 'Kochi',
    testPins: ['682042'], // campus test: only these exact PIN codes. Set to null to open the whole city.
    inviteOnly: true, // joining needs the secret INVITE_CODE, set on the server. Never write the code in this file: visitors can read it.
    maxMembers: 100, // stops a leaked code from filling the site. null = no cap
    get pins() { return this.testPins || this.cities[this.city]; },
    cities: { Bengaluru: ['560'], Mumbai: ['400'], Delhi: ['110'], Chennai: ['600'], Hyderabad: ['500'], Pune: ['411'], Kolkata: ['700'], Kochi: ['682'] },
    pinExcept: ['68255'], // Lakshadweep islands share Kochi's 682 prefix
    // Reviewed rule packs. Everything else is refused.
    countries: {
      IN: { name: 'India', region: 'SA', vat: 0.18, vatName: 'IGST', contract: 'Transfer of Property Act 1882, ss. 118-121 (exchange) and Indian Contract Act 1872',
        ack: [
          ['in-gst', 'Barter counts as a supply under section 7 of the CGST Act when done in the course of business. GST is then due on open market value (Rule 27).', 'https://cbic-gst.gov.in/valuation-rules.html', 'any'],
          ['in-nogift', 'Do not label the parcel a gift. A swapped item is not a gift, and most gift imports into India are barred.', null, 'import'],
        ],
        docs: [
          ['in-rbi', 'India treats offsetting an import against an export as counter-trade, which RBI considers only on application, through an escrow account in US dollars. Get written approval, or written confirmation from your AD Category-I bank that none is needed, and enter its reference.', RBI, 'cross'],
          ['in-used', 'Import of second-hand goods into India generally needs a DGFT authorisation. Enter the authorisation or exemption reference.', null, 'import-used'],
        ],
        block: [['in-drone', 'Import of assembled drones into India is prohibited.', 'import', /\b(drone|quadcopter)s?\b/i], ['in-antique', 'Antiquities over 100 years old cannot leave India.', 'export', /\b(antiquit(y|ies)|antiques?)\b/i]] },
      US: { name: 'United States', region: 'NA', vat: 0, vatName: 'import tax', contract: 'State contract law; UCC Article 2 as adopted by the state',
        ack: [
          ['us-tax', 'The IRS taxes barter: the fair market value of what you receive is income in the year you receive it. Keep your records.', 'https://www.irs.gov/taxtopics/tc420.html', 'any'],
          ['us-deminimis', 'The US$ 800 duty-free allowance is suspended. Expect duty on any value.', 'https://www.importexportrules.com/de-minimis/', 'import'],
        ] },
      GB: { name: 'United Kingdom', region: 'EU', vat: 0.2, vatName: 'import VAT', contract: 'Supply of Goods and Services Act 1982 and, for traders, Consumer Rights Act 2015',
        ack: [
          ['gb-vat', 'VAT-registered members must account for VAT on the value of what they receive in a barter.', null, 'any'],
          ['gb-low', 'Customs duty relief applies up to GBP 135, but VAT is still due.', 'https://www.importexportrules.com/de-minimis/', 'import'],
        ] },
      DE: { ...EU, name: 'Germany', region: 'EU', eu: true, vat: 0.19, vatName: 'import VAT', contract: 'Civil Code (BGB) s. 480 (Tausch)' },
      FR: { ...EU, name: 'France', region: 'EU', eu: true, vat: 0.2, vatName: 'import VAT', contract: 'Code civil arts. 1702-1707 (échange)' },
      CA: { name: 'Canada', region: 'NA', vat: 0.05, vatName: 'GST', contract: 'Provincial sale of goods and contract law; Civil Code of Québec art. 1795 (exchange)',
        ack: [['ca-value', 'Canada does not treat barter as a sale for export, so customs value is set by another method. Keep evidence of market value.', 'https://www.cbsa-asfc.gc.ca/import/valuation-valeur/customs-val-douane-eng.pdf', 'import']] },
      AU: { name: 'Australia', region: 'OC', vat: 0.1, vatName: 'GST', vatFrom: 650, contract: 'State Sale of Goods Acts and common law of contract',
        ack: [['au-bio', 'Biosecurity inspection applies. Clean soil, seeds, wood and plant matter off every item.', null, 'import'], ['au-gst', 'Business barter is assessable for income tax and GST at market value.', null, 'any']] },
      SG: { name: 'Singapore', region: 'SE', vat: 0.09, vatName: 'GST', vatFrom: 300, contract: 'Common law of contract; Sale of Goods Act by analogy',
        ack: [['sg-gst', 'GST-registered members must account for GST on barter at open market value.', null, 'any']] },
    },
    sanctioned: { IR: 'Iran', KP: 'North Korea', CU: 'Cuba', RU: 'Russia', BY: 'Belarus' },
    categories: {
      clothing: { name: 'Clothing and textiles' }, electronics: { name: 'Electronics', battery: true }, home: { name: 'Home and kitchen' },
      books: { name: 'Books and media' }, tools: { name: 'Tools and auto parts' }, sports: { name: 'Sports and outdoors' },
      toys: { name: 'Toys and games' }, music: { name: 'Musical instruments', wildlife: true }, art: { name: 'Art and handicraft', wildlife: true },
      jewellery: { name: 'Jewellery (non-bullion)', hold: 'Jewellery needs an assay or valuation certificate to cross a border. Enter its number.' },
      food: { name: 'Packaged food', noCross: 'Food cannot cross borders on Salesomega: import permits differ by product.' },
      plants: { name: 'Plants and seeds', noCross: 'Plants and seeds need phytosanitary permits and cannot cross borders on Salesomega.' },
      beauty: { name: 'Cosmetics', noCross: 'Cosmetics need product registration in most countries and cannot cross borders on Salesomega.' },
    },
    // Never listable, in any country.
    prohibited: [
      ['weapons and ammunition', /\b(guns?|pistols?|rifles?|revolvers?|firearms?|ammunition|ammo|grenades?|explosives?|fireworks|tasers?|switchblades?)\b/i],
      ['drugs and medicines', /\b(cocaine|heroin|cannabis|marijuana|ganja|opium|mdma|steroids?|antibiotics?|prescription (drug|medicine)s?)\b/i],
      ['tobacco, vapes and alcohol', /\b(cigarettes?|cigars?|tobacco|vapes?|e-?cigs?|whisk(e)?y|vodka|rum|wine|liquor|beer)\b/i],
      ['wildlife products and live animals', /\b(ivory|rhino horn|tortoiseshell|shahtoosh|tiger skin|pangolin|coral|live (animal|bird|fish)s?|pupp(y|ies)|kittens?)\b/i],
      ['money and money-like items', /\b(gift ?cards?|vouchers?|bullion|gold bars?|gold coins?|banknotes?|bitcoin|crypto(currency)?|stablecoins?|usdt|nfts?|shares|prepaid cards?|sim cards?|lottery)\b/i],
      ['counterfeits and stolen goods', /\b(replica|counterfeit|first copy|fake|knock-?off|stolen)\b/i],
      ['identity documents and people\'s data', /\b(passports?|aadhaar|driving licen[cs]es?|identity cards?|databases? of)\b/i],
      ['hazardous goods', /\b(petrol|gasoline|acid|pesticides?|radioactive|asbestos|mercury|aerosols?)\b/i],
    ],
  };
  if (typeof module !== 'undefined') module.exports = RULES; else root.RULES = RULES;
})(globalThis);
