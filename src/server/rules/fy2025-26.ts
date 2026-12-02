import "server-only"

import { fromRupees as r } from "@/lib/money"

import type { YearRules } from "./types"

/**
 * FY 2025-26 (AY 2026-27), resident individuals, Income Tax Act 1961 as amended by
 * Finance Act 2025. Checked 2 Dec 2026 against the Finance Acts 2025 and 2026, the
 * Finance Bill memoranda, and the e-filing portal's AY 2026-27 pages and ITR validation rules.
 *
 * Sources used below:
 * - FA 2025: Finance Act 2025 (No. 7 of 2025)
 * - FA 2026: Finance Act 2026 (No. 4 of 2026). Charges AY 2026-27 slabs, surcharge and cess.
 * - Portal: https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1
 * - ITR-1 rules: CBDT e-Filing ITR-1 Validation Rules AY 2026-27
 */
export const FY2025_26: YearRules = {
  year: "fy2025-26",
  act: "Income Tax Act 1961",

  cessBps: { value: 400, source: "FA 2026 s.2(6): 4% of income-tax and surcharge", verified: true },

  newRegime: {
    slabs: {
      value: [
        { upTo: r(4_00_000), rateBps: 0 },
        { upTo: r(8_00_000), rateBps: 500 },
        { upTo: r(12_00_000), rateBps: 1000 },
        { upTo: r(16_00_000), rateBps: 1500 },
        { upTo: r(20_00_000), rateBps: 2000 },
        { upTo: r(24_00_000), rateBps: 2500 },
        { upTo: null, rateBps: 3000 },
      ],
      source: "s.115BAC(1A)(iii), inserted by FA 2025 s.25",
      verified: true,
    },
    standardDeduction: {
      value: r(75_000),
      source: "s.16(ia) proviso; extended to 115BAC(1A)(iii) by Taxation Laws (Amendment) Act 2025 s.3; ITR-1 rule 215",
      verified: true,
    },
    rebate87A: {
      value: { incomeLimit: r(12_00_000), maxRebate: r(60_000), marginalRelief: true },
      source: "s.87A first proviso, amended by FA 2025 s.20. Not available against tax on 111A/112A gains (second proviso).",
      verified: true,
    },
    employerNpsPercent: {
      value: 14,
      source: "s.80CCD(2) proviso (Finance (No.2) Act 2024), any employer; ITR-1 rule 217",
      verified: true,
    },
    surcharge: {
      value: [
        { above: r(50_00_000), rateBps: 1000 },
        { above: r(1_00_00_000), rateBps: 1500 },
        { above: r(2_00_00_000), rateBps: 2500 },
      ],
      source: "FA 2026 s.2(4)(b) and s.2(5): maximum 25% in the new regime",
      verified: true,
    },
  },

  oldRegime: {
    slabs: {
      value: {
        below60: [
          { upTo: r(2_50_000), rateBps: 0 },
          { upTo: r(5_00_000), rateBps: 500 },
          { upTo: r(10_00_000), rateBps: 2000 },
          { upTo: null, rateBps: 3000 },
        ],
        "60to79": [
          { upTo: r(3_00_000), rateBps: 0 },
          { upTo: r(5_00_000), rateBps: 500 },
          { upTo: r(10_00_000), rateBps: 2000 },
          { upTo: null, rateBps: 3000 },
        ],
        "80plus": [
          { upTo: r(5_00_000), rateBps: 0 },
          { upTo: r(10_00_000), rateBps: 2000 },
          { upTo: null, rateBps: 3000 },
        ],
      },
      source: "FA 2026 First Schedule Part I-A Para A (residents)",
      verified: true,
    },
    standardDeduction: { value: r(50_000), source: "s.16(ia)", verified: true },
    rebate87A: {
      value: { incomeLimit: r(5_00_000), maxRebate: r(12_500), marginalRelief: false },
      source: "s.87A",
      verified: true,
    },
    professionalTaxMax: {
      value: r(2_500),
      source: "s.16(iii) allows tax on employment; Constitution Art. 276(2) caps that tax at ₹2,500 a year",
      verified: true,
    },
    sec80CLimit: { value: r(1_50_000), source: "s.80CCE (80C + 80CCC + 80CCD(1))", verified: true },
    sec80CCD1BLimit: { value: r(50_000), source: "s.80CCD(1B)", verified: true },
    employerNpsPercent: {
      value: { government: 14, other: 10 },
      source: "s.80CCD(2): 14% for Central or State Government employers, 10% for others (including PSUs)",
      verified: true,
    },
    sec80D: {
      value: { self: r(25_000), selfSenior: r(50_000), parents: r(25_000), parentsSenior: r(50_000) },
      source: "s.80D(2), (3), (4). Preventive check-ups (₹5,000 in total) count within these limits.",
      verified: true,
    },
    sec80TTA: { value: r(10_000), source: "s.80TTA: savings account interest, not for senior citizens", verified: true },
    sec80TTB: { value: r(50_000), source: "s.80TTB: deposit interest, residents aged 60 or more", verified: true },
    selfOccupiedInterestMax: {
      value: r(2_00_000),
      source: "s.24(b) with s.23(2): loan taken on or after 1-4-1999 to buy or build",
      verified: true,
    },
    hra: {
      value: {
        metroCities: ["delhi", "mumbai", "kolkata", "chennai"],
        metroPercent: 50,
        otherPercent: 40,
        rentAbovePercent: 10,
      },
      source: "s.10(13A) with Rule 2A. Only these 4 cities count as metro for FY 2025-26.",
      verified: true,
    },
    surcharge: {
      value: [
        { above: r(50_00_000), rateBps: 1000 },
        { above: r(1_00_00_000), rateBps: 1500 },
        { above: r(2_00_00_000), rateBps: 2500 },
        { above: r(5_00_00_000), rateBps: 3700 },
      ],
      source: "FA 2026 First Schedule Part I-A Para F",
      verified: true,
    },
    sec80GG: {
      value: { perMonth: r(5_000), percentOfIncome: 25, rentAbovePercent: 10 },
      source: "s.80GG as amended by FA 2016 (₹5,000 a month; CBDT Circular 3/2017 para 22); Rule 11B: declaration in Form 10BA; ITR validation rules 192, 761",
      verified: true,
    },
    sec80DD: {
      value: { disability: r(75_000), severe: r(1_25_000) },
      source: "s.80DD(1) as substituted by FA 2015: flat deduction; ₹1,25,000 for severe disability (80% or more); Form 10-IA (Rule 11A)",
      verified: true,
    },
    sec80U: {
      value: { disability: r(75_000), severe: r(1_25_000) },
      source: "s.80U(1) as amended by FA 2015: flat deduction; ₹1,25,000 for severe disability (80% or more)",
      verified: true,
    },
    sec80DDB: {
      value: { normal: r(40_000), senior: r(1_00_000) },
      source: "s.80DDB with Rule 11DD: actual cost less insurance or employer reimbursement, up to ₹40,000 (₹1,00,000 for a senior citizen, FA 2018)",
      verified: true,
    },
    sec80EEA: {
      value: r(1_50_000),
      source: "s.80EEA(1),(3),(4): loan sanctioned 1-4-2019 to 31-3-2022 (FA 2021), stamp duty value up to ₹45 lakh; same interest not deductible twice",
      verified: true,
    },
    sec80EEB: {
      value: r(1_50_000),
      source: "s.80EEB: loan from a bank or qualifying NBFC for an electric vehicle, sanctioned 1-4-2019 to 31-3-2023",
      verified: true,
    },
    preConstructionInstalments: {
      value: 5,
      source: "s.24(b), Explanation: pre-construction interest in five equal instalments from the year of completion, within the ₹2,00,000 cap (FA 2016; Circular 3/2017 para 51)",
      verified: true,
    },
    healthCheckupMax: {
      value: r(5_000),
      source: "s.80D(2A): preventive health check-ups up to ₹5,000 in total across self and parents, within the 80D limits; s.80D(2B): only these may be paid in cash",
      verified: true,
    },
  },

  dividendSurchargeCapBps: {
    value: 1500,
    source:
      "FA 2025 First Schedule Part III Para A and Finance Bill 2026 Part I-A (same wording): surcharge on the tax on dividends " +
      "capped at 15%; 25%/37% apply to the rest only if income without dividends is itself above ₹2 crore/₹5 crore",
    verified: true,
  },

  filing: {
    value: {
      dueDate: "2026-07-31",
      belatedBy: "2026-12-31",
      revisedBy: "2027-03-31",
      lateFee: { incomeLimit: r(5_00_000), small: r(1_000), large: r(5_000) },
      revisionFee: { from: "2027-01-01", incomeLimit: r(5_00_000), small: r(1_000), large: r(5_000) },
      verifyWithinDays: 30,
      itr1IncomeLimit: r(50_00_000),
      itr1HouseProperties: 2,
      itr1LtcgLimit: r(1_25_000),
      itr1AgriculturalLimit: r(5_000),
      assessmentYear: "2026-27",
    },
    source:
      "s.139(1) due date 31-7-2026 (ITR-1 schema v1.1 ItrFilingDueDate; not extended for non-audit ITR-1); " +
      "s.139(4) belated by 31-12-2026 with fee u/s 234F; s.139(5) as amended by FA 2026: revised by 31-3-2027, " +
      "fee u/s 234-I after 31-12-2026 (ITR-1 validation rules 324, 328); old regime not allowed after the due date " +
      "(s.115BAC(6), validation rule 151); e-verify within 30 days (Notification 2/2024); ITR-1 limits: Rule 12 and " +
      "Notification 45/2026 (G.S.R. 226(E), 30-3-2026)",
    verified: true,
  },

  advanceTaxThreshold: {
    value: r(10_000),
    source:
      "s.208 with s.209(1)(d): advance tax is due when the year's tax after TDS/TCS is ₹10,000 or more; " +
      "s.207(2): resident senior citizens with no business income are exempt",
    verified: true,
  },
}
