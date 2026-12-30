// Realistic Kenya School of Law (KSL) Advocates Training Programme (ATP 100–108)
// mock dataset for standalone frontend demo & pitch walkthroughs.

const SAMPLE_VIDEOS = [
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
]

function daysFromNowISO(days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString()
}

function hoursAgoISO(hours) {
  const d = new Date()
  d.setHours(d.getHours() - hours)
  return d.toISOString()
}

export const EXAM_SERIES_INFO = {
  label: 'Nov 2026 Bar Exams',
  subtitle: 'KSL ATP Written & Oral Series',
}

export const DEFAULT_STUDENT_ID = 'user-student-wanjiku'
export const DEFAULT_ADMIN_ID = 'user-admin-siwolo'

export const INITIAL_USERS = [
  {
    id: DEFAULT_STUDENT_ID,
    full_name: 'Wanjiku Mwangi',
    email: 'wanjiku.mwangi@kslstudent.ac.ke',
    role: 'student',
    phone: '0712 345 678',
    created_at: daysFromNowISO(-42),
  },
  {
    id: DEFAULT_ADMIN_ID,
    full_name: 'Adv. Peter O. Siwolo',
    email: 'siwolo@kogutaacademy.com',
    role: 'admin',
    phone: '0722 890 123',
    created_at: daysFromNowISO(-180),
  },
  {
    id: 'user-student-brian',
    full_name: 'Brian Ochieng',
    email: 'brian.ochieng@kslstudent.ac.ke',
    role: 'student',
    phone: '0701 445 812',
    created_at: daysFromNowISO(-35),
  },
  {
    id: 'user-student-amina',
    full_name: 'Amina Hassan',
    email: 'amina.hassan@kslstudent.ac.ke',
    role: 'student',
    phone: '0724 551 903',
    created_at: daysFromNowISO(-27),
  },
  {
    id: 'user-student-kevin',
    full_name: 'Kevin Kiprop',
    email: 'kevin.kiprop@kslstudent.ac.ke',
    role: 'student',
    phone: '0790 118 402',
    created_at: daysFromNowISO(-19),
  },
  {
    id: 'user-student-faith',
    full_name: 'Faith Mutua',
    email: 'faith.mutua@kslstudent.ac.ke',
    role: 'student',
    phone: '0718 672 309',
    created_at: daysFromNowISO(-11),
  },
]

export const INITIAL_UNITS = [
  {
    id: 'unit-atp-100',
    code: 'ATP 100',
    title: 'Civil Litigation',
    tagline: 'Pleadings, injunctions, execution & appeals',
    description:
      'Complete Bar exam mastery of civil procedure in Kenyan courts: jurisdiction, originating pleadings, interlocutory injunctions, pre-trial conferences, execution of decrees, and civil appeals.',
    price_kes: 4000,
    access_duration_days: 180,
    is_active: true,
    sort_order: 1,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-101',
    code: 'ATP 101',
    title: 'Criminal Litigation',
    tagline: 'Bail, charge sheets, trial & sentencing',
    description:
      'Structured revision of the Criminal Procedure Code: arrest and detention, bail & bond policy guidelines, framing of charge sheets, plea taking, trial procedure, sentencing, and revision.',
    price_kes: 3500,
    access_duration_days: 180,
    is_active: true,
    sort_order: 2,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-102',
    code: 'ATP 102',
    title: 'Probate and Administration',
    tagline: 'Wills, intestacy, grants & Cap 160',
    description:
      'Testate and intestate succession under the Law of Succession Act (Cap 160), petitions for grants of representation, confirmation, revocation, dependants’ applications, and estate accounts.',
    price_kes: 3500,
    access_duration_days: 180,
    is_active: true,
    sort_order: 3,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-103',
    code: 'ATP 103',
    title: 'Legal Writing and Drafting',
    tagline: 'Opinions, bills, contracts & notices',
    description:
      'High-scoring drafting technique for legal opinions, legislative bills, statutory instruments, commercial agreements, demand letters, and persuasive Bar examination memoranda.',
    price_kes: 3500,
    access_duration_days: 180,
    is_active: true,
    sort_order: 4,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-104',
    code: 'ATP 104',
    title: 'Trial Advocacy',
    tagline: 'Case theory, cross-exam & submissions',
    description:
      'Practical courtroom persuasion covering case theory construction, opening statements, examination-in-chief, destructive cross-examination, evidentiary objections, and closing submissions.',
    price_kes: 3500,
    access_duration_days: 180,
    is_active: true,
    sort_order: 5,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-105',
    code: 'ATP 105',
    title: 'Professional Ethics',
    tagline: 'Fiduciary duty, undertakings & discipline',
    description:
      'Deep analysis of the Advocates Act (Cap 16), LSK Code of Standards of Professional Practice and Ethical Conduct, conflict of interest, professional undertakings, and disciplinary tribunal practice.',
    price_kes: 3000,
    access_duration_days: 180,
    is_active: true,
    sort_order: 6,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-106',
    code: 'ATP 106',
    title: 'Legal Practice Management',
    tagline: 'Client accounts, ARO billing & firm ops',
    description:
      'Law firm formation, Advocates (Accounts) Rules, client vs. office account bookkeeping, Advocates Remuneration Order (ARO) taxation, HR compliance, and risk management.',
    price_kes: 3500,
    access_duration_days: 180,
    is_active: true,
    sort_order: 7,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-107',
    code: 'ATP 107',
    title: 'Conveyancing',
    tagline: 'Ardhisasa, sale agreements, stamp duty & charges',
    description:
      'Kenyan land registration regimes (Land Registration Act 2012), sale agreements, due diligence searches, transfers, charges, leases, land control consent, stamp duty, and Ardhisasa workflows.',
    price_kes: 4500,
    access_duration_days: 180,
    is_active: true,
    sort_order: 8,
    lecturer: 'Adv. Peter O. Siwolo',
  },
  {
    id: 'unit-atp-108',
    code: 'ATP 108',
    title: 'Commercial Transactions',
    tagline: 'Companies Act, M&A, MPSR & insolvency',
    description:
      'Companies Act 2015 governance, mergers and acquisitions, insolvency and administration, movable property security rights (MPSR), commercial contracts, and capital markets compliance.',
    price_kes: 4000,
    access_duration_days: 180,
    is_active: true,
    sort_order: 9,
    lecturer: 'Adv. Peter O. Siwolo',
  },
]

export const INITIAL_LESSONS = [
  // ATP 100 — Civil Litigation
  {
    id: 'les-100-1',
    unit_id: 'unit-atp-100',
    title: 'Jurisdiction, Choice of Forum & Originating Pleadings',
    description:
      'Pecuniary and territorial jurisdiction under the Magistrates’ Courts Act & High Court, drafting Plaints, Fast-Track vs. Multi-Track rules, and verifying affidavits.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP100-01-Jurisdiction-and-Pleadings.pdf',
    duration_seconds: 2880,
    sort_order: 1,
    key_authorities: 'Owners of Motor Vessel Lillian S v Caltex Oil (Kenya) Ltd [1989] KLR 1; Civil Procedure Rules 2010 Orders 3 & 4.',
  },
  {
    id: 'les-100-2',
    unit_id: 'unit-atp-100',
    title: 'Summons to Enter Appearance, Service & Default Judgments',
    description:
      'Personal and substituted service under Order 5, electronic service via WhatsApp/email, computation of time, and setting aside ex parte judgments under Order 10.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP100-02-Service-and-Default-Judgments.pdf',
    duration_seconds: 2460,
    sort_order: 2,
    key_authorities: 'Shah v Mbogo [1967] EA 116; Patel v E.A. Cargo Handling Services Ltd [1974] EA 75; Order 5 & Order 10 CPR.',
  },
  {
    id: 'les-100-3',
    unit_id: 'unit-atp-100',
    title: 'Interlocutory Injunctions, Anton Piller & Summary Judgment',
    description:
      'Applying Giella v Cassman Brown principles, drafting Notice of Motion applications under Order 40, Mareva freezing orders, and striking out pleadings under Order 2 Rule 15.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP100-03-Interlocutory-Injunctions-and-Orders.pdf',
    duration_seconds: 3240,
    sort_order: 3,
    key_authorities: 'Giella v Cassman Brown [1973] EA 358; Mrao Ltd v First American Bank [2003] KLR 125; Nguruman Ltd v Jan Bonde Nielsen [2014] eKLR.',
  },
  {
    id: 'les-100-4',
    unit_id: 'unit-atp-100',
    title: 'Execution of Decrees, Stay Pending Appeal & Review',
    description:
      'Attachment and sale, garnishee proceedings, Notice to Show Cause, substantive conditions for stay under Order 42 Rule 6, and grounds for Review under Order 45.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP100-04-Execution-Stay-and-Appeals.pdf',
    duration_seconds: 2700,
    sort_order: 4,
    key_authorities: 'Butt v Rent Restriction Tribunal [1982] KLR 417; National Bank of Kenya v Ndungu Njau [1997] eKLR; Orders 22, 42 & 45.',
  },

  // ATP 101 — Criminal Litigation
  {
    id: 'les-101-1',
    unit_id: 'unit-atp-101',
    title: 'Arrest, Rights of an Arrested Person & Bail/Bond Applications',
    description:
      'Constitutional safeguards under Article 49, 24-hour rule, anticipatory bail, Judiciary Bail and Bond Policy Guidelines, and compelling reasons for denial of bail.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP101-01-Arrest-and-Bail-Bond.pdf',
    duration_seconds: 2640,
    sort_order: 1,
    key_authorities: 'Constitution of Kenya Art. 49 & 50; Republic v Danson Mgunya [2010] eKLR; Judiciary Bail & Bond Policy Guidelines.',
  },
  {
    id: 'les-101-2',
    unit_id: 'unit-atp-101',
    title: 'Drafting Valid Charge Sheets & Detecting Duplicity Defects',
    description:
      'Rules under Section 134–137 CPC, statement vs. particulars of offence, joinder of counts and accused persons, alternative counts, and curing defects under Section 382 CPC.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP101-02-Charge-Sheet-Drafting.pdf',
    duration_seconds: 3060,
    sort_order: 2,
    key_authorities: 'Sigilani v Republic [2004] 2 KLR 480; Jason Akumu Yongo v Republic [1983] eKLR; Sections 134–137 & 382 CPC.',
  },
  {
    id: 'les-101-3',
    unit_id: 'unit-atp-101',
    title: 'Plea Taking, Plea Bargaining & No Case to Answer',
    description:
      'Strict Adan v Republic plea-taking protocol, Criminal Procedure (Plea Bargaining) Rules, prima facie case threshold under Section 210 & 211 CPC, and defence election.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP101-03-Plea-Taking-and-Trial.pdf',
    duration_seconds: 2520,
    sort_order: 3,
    key_authorities: 'Adan v Republic [1973] EA 445; Ramanlal Trambaklal Bhatt v R [1957] EA 332; Sections 137A–137O & 211 CPC.',
  },
  {
    id: 'les-101-4',
    unit_id: 'unit-atp-101',
    title: 'Sentencing Guidelines, Criminal Appeals & High Court Revision',
    description:
      'Mitigation, Muruatetu jurisprudence on mandatory sentences, drafting Petitions of Appeal, bail pending appeal, and supervisory revision powers under Sections 362–364 CPC.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP101-04-Sentencing-Appeals-and-Revision.pdf',
    duration_seconds: 2340,
    sort_order: 4,
    key_authorities: 'Francis Karioko Muruatetu v Republic [2017] eKLR; Jivraj Shah v Republic [1986] KLR 605.',
  },

  // ATP 102 — Probate and Administration
  {
    id: 'les-102-1',
    unit_id: 'unit-atp-102',
    title: 'Testate Succession: Valid Wills, Capacity & Revocation',
    description:
      'Formalities of written and oral wills under Cap 160, testamentary capacity (Banks v Goodfellow), doctrine of dependent relative revocation, and mutual wills.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP102-01-Wills-and-Testate-Succession.pdf',
    duration_seconds: 2760,
    sort_order: 1,
    key_authorities: 'Law of Succession Act Cap 160 ss. 5–22; In re Estate of Julius Mimano (Deceased) [2019] eKLR.',
  },
  {
    id: 'les-102-2',
    unit_id: 'unit-atp-102',
    title: 'Intestate Distribution: Monogamous & Polygamous Estates',
    description:
      'Application of Sections 35, 36, 38, and 40 of the Law of Succession Act, life interest of surviving spouse, equal distribution among children, and handling polygamous houses.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP102-02-Intestate-Distribution-Rules.pdf',
    duration_seconds: 2940,
    sort_order: 2,
    key_authorities: 'Rono v Rono [2005] eKLR; In re Estate of John Musambayi Katumanga [2014] eKLR; Cap 160 ss. 35–40.',
  },
  {
    id: 'les-102-3',
    unit_id: 'unit-atp-102',
    title: 'Petitioning for Grants, Limited Grants & Confirmation',
    description:
      'Step-by-step P&A forms (P&A 80, 5, 11, 57, 38), Limited Grants Ad Litem & Ad Colligenda Bona, summons for confirmation, and protests against distribution.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP102-03-Grants-and-Confirmation-Forms.pdf',
    duration_seconds: 3120,
    sort_order: 3,
    key_authorities: 'Probate and Administration Rules; Cap 160 ss. 51, 54, 67 & 71.',
  },
  {
    id: 'les-102-4',
    unit_id: 'unit-atp-102',
    title: 'Revocation of Grants & Section 26 Dependants’ Provisions',
    description:
      'Drafting Summons for Revocation under Section 76 (fraud, concealment, defective proceedings) and reasonable provision claims for omitted dependants under Section 26 & 29.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP102-04-Revocation-and-Dependants.pdf',
    duration_seconds: 2400,
    sort_order: 4,
    key_authorities: 'Matheka & Another v Matheka [2005] 2 KLR 455; Cap 160 ss. 26, 29 & 76.',
  },

  // ATP 103 — Legal Writing and Drafting
  {
    id: 'les-103-1',
    unit_id: 'unit-atp-103',
    title: 'Structuring Legal Opinions & Client Advisory Memoranda',
    description:
      'IRAC/CREAC mastery for KSL Bar exams, framing concise legal issues, synthesizing Kenyan statutory and case authorities, and writing decisive client recommendations.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP103-01-Legal-Opinions-and-Memos.pdf',
    duration_seconds: 2580,
    sort_order: 1,
    key_authorities: 'Plain English Legal Drafting Principles; KSL Examiner Reports on Legal Opinion Structure.',
  },
  {
    id: 'les-103-2',
    unit_id: 'unit-atp-103',
    title: 'Legislative Drafting: Bills, Memoranda & Subsidiary Legislation',
    description:
      'Anatomy of a Parliamentary Bill: long title, preamble, commencement, interpretation clauses, substantive provisions, schedules, and Statutory Instruments Act compliance.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP103-02-Legislative-Drafting-Guide.pdf',
    duration_seconds: 3180,
    sort_order: 2,
    key_authorities: 'Statutory Instruments Act No. 23 of 2013; Interpretation and General Provisions Act Cap 2.',
  },
  {
    id: 'les-103-3',
    unit_id: 'unit-atp-103',
    title: 'Commercial Contract Drafting: Boilerplate & Operative Clauses',
    description:
      'Drafting recitals, definitions, representations, indemnities, force majeure, termination, dispute resolution clauses, and execution blocks without ambiguity.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP103-03-Contract-Drafting-Mastery.pdf',
    duration_seconds: 2820,
    sort_order: 3,
    key_authorities: 'Law of Contract Act Cap 23; National Bank of Kenya v Pipeplastic Samkolit [2001] eKLR.',
  },
  {
    id: 'les-103-4',
    unit_id: 'unit-atp-103',
    title: 'Demand Letters, Legal Notices & Cabinet Memoranda',
    description:
      'Drafting statutory notices to the Attorney General (Government Proceedings Act), demand letters under Order 3, and policy-driven Cabinet Memoranda.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP103-04-Demand-Letters-and-Notices.pdf',
    duration_seconds: 2220,
    sort_order: 4,
    key_authorities: 'Government Proceedings Act Cap 40 s. 13A; Civil Procedure Rules Order 3.',
  },

  // ATP 104 — Trial Advocacy
  {
    id: 'les-104-1',
    unit_id: 'unit-atp-104',
    title: 'Developing a Persuasive Case Theory & Theme',
    description:
      'Translating raw facts and witness statements into a cohesive legal and factual theory that anchors your opening, examinations, and final submissions.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP104-01-Case-Theory-and-Theme.pdf',
    duration_seconds: 2340,
    sort_order: 1,
    key_authorities: 'Thomas Mauet, Trial Techniques; KSL Trial Advocacy Oral Assessment Rubric.',
  },
  {
    id: 'les-104-2',
    unit_id: 'unit-atp-104',
    title: 'Opening Statements & Examination-in-Chief Mastery',
    description:
      'Delivering non-argumentative openings, avoiding leading questions during examination-in-chief, pig-gybacking techniques, and laying foundations for documentary exhibits.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP104-02-Opening-and-Exam-in-Chief.pdf',
    duration_seconds: 2760,
    sort_order: 2,
    key_authorities: 'Evidence Act Cap 80 ss. 145–151 & s. 106B (Electronic Evidence).',
  },
  {
    id: 'les-104-3',
    unit_id: 'unit-atp-104',
    title: 'Cross-Examination, Impeachment & Courtroom Objections',
    description:
      'One-fact-per-question leading control, impeaching hostile witnesses with prior inconsistent statements, Browne v Dunn rule, and timely evidentiary objections.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP104-03-Cross-Examination-and-Objections.pdf',
    duration_seconds: 3000,
    sort_order: 3,
    key_authorities: 'Evidence Act Cap 80 ss. 154–163; Browne v Dunn (1893) 6 R 67.',
  },
  {
    id: 'les-104-4',
    unit_id: 'unit-atp-104',
    title: 'Closing Arguments, Re-Examination & Appellate Advocacy',
    description:
      'Weaving admitted evidence into compelling closing arguments, rehabilitating witnesses on re-examination, and handling tough judicial questioning in appellate courts.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP104-04-Closing-and-Appellate-Advocacy.pdf',
    duration_seconds: 2460,
    sort_order: 4,
    key_authorities: 'Court of Appeal Rules 2022; KSL Moot & Oral Exam Best Practices.',
  },

  // ATP 105 — Professional Ethics
  {
    id: 'les-105-1',
    unit_id: 'unit-atp-105',
    title: 'Admission, Practising Certificates & Unqualified Persons',
    description:
      'Qualifications for admission under the Advocates Act, validity of pleadings drawn by advocates without current practising certificates, and Section 34 prohibitions.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP105-01-Admission-and-Practising-Certificates.pdf',
    duration_seconds: 2400,
    sort_order: 1,
    key_authorities: 'National Bank of Kenya v Anaj Warehousing Ltd [2015] eKLR; Advocates Act Cap 16 ss. 9, 31–34.',
  },
  {
    id: 'les-105-2',
    unit_id: 'unit-atp-105',
    title: 'Fiduciary Duties, Conflict of Interest & Client Confidentiality',
    description:
      'Advocate-client privilege under Section 134 Evidence Act, acting for both parties in conveyancing, disqualification applications, and LSK SOPPEC standards.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP105-02-Fiduciary-Duties-and-Conflict.pdf',
    duration_seconds: 2640,
    sort_order: 2,
    key_authorities: 'King Woolen Mills Ltd v Kaplan & Stratton [1993] eKLR; Delphis Bank v Channan Singh Chatthe [2005] eKLR.',
  },
  {
    id: 'les-105-3',
    unit_id: 'unit-atp-105',
    title: 'Professional Undertakings & Enforcement Procedures',
    description:
      'Nature of binding undertakings in Kenyan practice, drafting clear conditional undertakings, summary enforcement via Originating Summons under Order 52 Rule 7.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP105-03-Professional-Undertakings.pdf',
    duration_seconds: 2520,
    sort_order: 3,
    key_authorities: 'Kenya Reinsurance Corporation v V.E. Muguku Muriu & Co. [1996] eKLR; Civil Procedure Rules Order 52 Rule 7.',
  },
  {
    id: 'les-105-4',
    unit_id: 'unit-atp-105',
    title: 'Advocates Complaints Commission & Disciplinary Tribunal',
    description:
      'Filing disciplinary complaints, professional misconduct vs. negligence, sanctions (admonishment, fine, suspension, striking off), and appeals to the High Court.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP105-04-Disciplinary-Mechanisms.pdf',
    duration_seconds: 2280,
    sort_order: 4,
    key_authorities: 'Advocates Act Cap 16 Part X & XI; LSK Code of Standards (SOPPEC 2016).',
  },

  // ATP 106 — Legal Practice Management
  {
    id: 'les-106-1',
    unit_id: 'unit-atp-106',
    title: 'Setting Up a Law Firm: Structures, Licensing & Compliance',
    description:
      'Sole proprietorship, partnerships, LLPs under the Limited Liability Partnership Act, LSK firm name registration, statutory deductions, and KRA/data protection compliance.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP106-01-Law-Firm-Setup-and-Governance.pdf',
    duration_seconds: 2460,
    sort_order: 1,
    key_authorities: 'Limited Liability Partnership Act 2011; Partnerships Act 2012; Data Protection Act 2019.',
  },
  {
    id: 'les-106-2',
    unit_id: 'unit-atp-106',
    title: 'Advocates Accounts Rules: Client vs. Office Bookkeeping',
    description:
      'Double-entry accounting for law firms, separating client money from office funds, cash books, client ledgers, bank reconciliations, and Accountant’s Certificate rules.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP106-02-Advocates-Accounts-and-Ledgers.pdf',
    duration_seconds: 3360,
    sort_order: 2,
    key_authorities: 'Advocates (Accounts) Rules; Advocates (Accountant’s Certificate) Rules.',
  },
  {
    id: 'les-106-3',
    unit_id: 'unit-atp-106',
    title: 'Billing & Taxation under the Advocates Remuneration Order',
    description:
      'Computing instruction fees in Schedule 1 (conveyancing) and Schedule 6 (High Court litigation), getting-up fees, Advocates-Client vs. Party-and-Party bills, and references.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP106-03-ARO-Billing-and-Taxation.pdf',
    duration_seconds: 3120,
    sort_order: 3,
    key_authorities: 'Advocates Remuneration Order 2014; Joreth Ltd v Kigano & Associates [2002] eKLR.',
  },
  {
    id: 'les-106-4',
    unit_id: 'unit-atp-106',
    title: 'Procurement, HR Management & Office Front-Office Systems',
    description:
      'Employment Act compliance for associates and clerks, conflict checking systems, diary & bring-up systems, file retention policies, and professional indemnity insurance.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP106-04-HR-Risk-and-Office-Systems.pdf',
    duration_seconds: 2160,
    sort_order: 4,
    key_authorities: 'Employment Act 2007; Advocates (Professional Indemnity) Regulations.',
  },

  // ATP 107 — Conveyancing
  {
    id: 'les-107-1',
    unit_id: 'unit-atp-107',
    title: 'Land Registration Regimes, Due Diligence & Ardhisasa Searches',
    description:
      'Harmonization under the Land Registration Act 2012, official searches on Ardhisasa, Ndung’u Report checks, spousal consent, overriding interests, and caution/restriction searches.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP107-01-Land-Regimes-and-Due-Diligence.pdf',
    duration_seconds: 2940,
    sort_order: 1,
    key_authorities: 'Land Registration Act No. 3 of 2012 ss. 24–28; Dina Management Ltd v County Gov. of Mombasa [2023] KESC.',
  },
  {
    id: 'les-107-2',
    unit_id: 'unit-atp-107',
    title: 'Drafting Sale Agreements & LSK Conditions of Sale (2015)',
    description:
      'Mandatory elements under Section 3(3) Law of Contract Act, stakeholder deposits, completion documents checklist, 21-day completion notice, and remedies for breach.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP107-02-Sale-Agreements-and-Completion.pdf',
    duration_seconds: 3180,
    sort_order: 2,
    key_authorities: 'Law of Contract Act Cap 23 s. 3(3); LSK Conditions of Sale 2015.',
  },
  {
    id: 'les-107-3',
    unit_id: 'unit-atp-107',
    title: 'Consents, Stamp Duty Valuation & Transfer Registration',
    description:
      'Land Control Board consent (6-month rule & Aliaza v Saul), rates & land rent clearances, CGT (15%) & Stamp Duty (4% urban / 2% rural), and executing Form LRA 33.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP107-03-Consents-Stamp-Duty-and-Transfers.pdf',
    duration_seconds: 2820,
    sort_order: 3,
    key_authorities: 'Land Control Act Cap 302; Stamp Duty Act Cap 480; Aliaza v Saul [2022] KECA.',
  },
  {
    id: 'les-107-4',
    unit_id: 'unit-atp-107',
    title: 'Charges, Statutory Power of Sale & Commercial Leases',
    description:
      'Creating formal and informal charges under the Land Act 2012, mandatory Section 90 (90-day) & Section 96 (40-day) notices, forced sale valuation, and controlled vs. commercial leases.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP107-04-Charges-and-Leases.pdf',
    duration_seconds: 3060,
    sort_order: 4,
    key_authorities: 'Land Act No. 6 of 2012 ss. 78–104; Landlord and Tenant (Shops, Hotels & Catering Establishments) Act Cap 301.',
  },

  // ATP 108 — Commercial Transactions
  {
    id: 'les-108-1',
    unit_id: 'unit-atp-108',
    title: 'Company Incorporation, Directors’ Duties & Beneficial Ownership',
    description:
      'Formation via eCitizen/BRS under Companies Act 2015, codified statutory duties of directors (ss. 140–147), derivative actions, and Beneficial Ownership Register compliance.',
    video_url: SAMPLE_VIDEOS[2],
    status: 'ready',
    notes_pdf_url: 'ATP108-01-Companies-Act-Governance.pdf',
    duration_seconds: 2880,
    sort_order: 1,
    key_authorities: 'Companies Act No. 17 of 2015 ss. 140–147, 238–242 & s. 93A.',
  },
  {
    id: 'les-108-2',
    unit_id: 'unit-atp-108',
    title: 'Mergers, Acquisitions & Competition Authority Approvals',
    description:
      'Share purchase vs. asset purchase structuring, legal due diligence, CAK merger notification thresholds, Transfer of Businesses Act notices, and post-closing filings.',
    video_url: SAMPLE_VIDEOS[0],
    status: 'ready',
    notes_pdf_url: 'ATP108-02-Mergers-Acquisitions-and-CAK.pdf',
    duration_seconds: 3240,
    sort_order: 2,
    key_authorities: 'Competition Act No. 12 of 2010; Transfer of Businesses Act Cap 500; CMA Take-Over Regulations.',
  },
  {
    id: 'les-108-3',
    unit_id: 'unit-atp-108',
    title: 'Secured Lending & Movable Property Security Rights (MPSR)',
    description:
      'Drafting debentures, fixed vs. floating charges, perfection by registration on the MPSR portal and BRS, priority rules, and cross-border syndicated facilities.',
    video_url: SAMPLE_VIDEOS[1],
    status: 'ready',
    notes_pdf_url: 'ATP108-03-Secured-Lending-and-MPSR.pdf',
    duration_seconds: 2700,
    sort_order: 3,
    key_authorities: 'Movable Property Security Rights Act No. 13 of 2017; Companies Act 2015 Part XXXI.',
  },
  {
    id: 'les-108-4',
    unit_id: 'unit-atp-108',
    title: 'Corporate Insolvency, Administration & Liquidation',
    description:
      'Insolvency Act 2015 rescue culture: Company Voluntary Arrangements (CVA), Administration orders, moratorium protection, statutory demands, and priority of preferential creditors.',
    video_url: SAMPLE_VIDEOS[3],
    status: 'ready',
    notes_pdf_url: 'ATP108-04-Corporate-Insolvency-Rescue.pdf',
    duration_seconds: 2940,
    sort_order: 4,
    key_authorities: 'Insolvency Act No. 18 of 2015; In re Nakumatt Holdings Ltd [2018] eKLR.',
  },
]

export const INITIAL_ENROLLMENTS = [
  // Default Student (Wanjiku Mwangi) — 3 enrolled units so dashboard shows both Enrolled & Locked
  {
    id: 'enr-1',
    user_id: DEFAULT_STUDENT_ID,
    unit_id: 'unit-atp-100',
    expires_at: daysFromNowISO(164),
    access_source: 'paystack',
    mpesa_receipt: 'SJK92M41QA',
    created_at: daysFromNowISO(-16),
    updated_at: daysFromNowISO(-16),
  },
  {
    id: 'enr-2',
    user_id: DEFAULT_STUDENT_ID,
    unit_id: 'unit-atp-101',
    expires_at: daysFromNowISO(152),
    access_source: 'paystack',
    mpesa_receipt: 'SJE14P88KL',
    created_at: daysFromNowISO(-28),
    updated_at: daysFromNowISO(-28),
  },
  {
    id: 'enr-3',
    user_id: DEFAULT_STUDENT_ID,
    unit_id: 'unit-atp-107',
    expires_at: daysFromNowISO(175),
    access_source: 'manual_admin',
    granted_by: DEFAULT_ADMIN_ID,
    created_at: daysFromNowISO(-5),
    updated_at: daysFromNowISO(-5),
  },

  // Other mock students for Admin Portal Student Access view
  {
    id: 'enr-4',
    user_id: 'user-student-brian',
    unit_id: 'unit-atp-100',
    expires_at: daysFromNowISO(140),
    access_source: 'paystack',
    mpesa_receipt: 'SJA71R09MN',
    created_at: daysFromNowISO(-40),
    updated_at: daysFromNowISO(-40),
  },
  {
    id: 'enr-5',
    user_id: 'user-student-brian',
    unit_id: 'unit-atp-108',
    expires_at: daysFromNowISO(170),
    access_source: 'paystack',
    mpesa_receipt: 'SJL03T54XZ',
    created_at: daysFromNowISO(-10),
    updated_at: daysFromNowISO(-10),
  },
  {
    id: 'enr-6',
    user_id: 'user-student-amina',
    unit_id: 'unit-atp-102',
    expires_at: daysFromNowISO(161),
    access_source: 'paystack',
    mpesa_receipt: 'SJH66W23BC',
    created_at: daysFromNowISO(-19),
    updated_at: daysFromNowISO(-19),
  },
  {
    id: 'enr-7',
    user_id: 'user-student-amina',
    unit_id: 'unit-atp-107',
    expires_at: daysFromNowISO(168),
    access_source: 'manual_admin',
    granted_by: DEFAULT_ADMIN_ID,
    created_at: daysFromNowISO(-12),
    updated_at: daysFromNowISO(-12),
  },
  {
    id: 'enr-8',
    user_id: 'user-student-kevin',
    unit_id: 'unit-atp-103',
    expires_at: daysFromNowISO(173),
    access_source: 'paystack',
    mpesa_receipt: 'SJK45V12RT',
    created_at: daysFromNowISO(-7),
    updated_at: daysFromNowISO(-7),
  },
  {
    id: 'enr-9',
    user_id: 'user-student-faith',
    unit_id: 'unit-atp-105',
    expires_at: daysFromNowISO(177),
    access_source: 'manual_admin',
    granted_by: DEFAULT_ADMIN_ID,
    created_at: daysFromNowISO(-3),
    updated_at: daysFromNowISO(-3),
  },
]

export const INITIAL_PROGRESS = [
  // Wanjiku Mwangi progress across ATP 100, ATP 101, ATP 107
  {
    id: 'prog-1',
    user_id: DEFAULT_STUDENT_ID,
    lesson_id: 'les-100-1',
    completed: true,
    last_watched_at: hoursAgoISO(48),
  },
  {
    id: 'prog-2',
    user_id: DEFAULT_STUDENT_ID,
    lesson_id: 'les-100-2',
    completed: true,
    last_watched_at: hoursAgoISO(26),
  },
  {
    id: 'prog-3',
    user_id: DEFAULT_STUDENT_ID,
    lesson_id: 'les-100-3',
    completed: false,
    last_watched_at: hoursAgoISO(3), // Most recently watched -> "Continue Watching"
  },
  {
    id: 'prog-4',
    user_id: DEFAULT_STUDENT_ID,
    lesson_id: 'les-101-1',
    completed: true,
    last_watched_at: hoursAgoISO(72),
  },
  {
    id: 'prog-5',
    user_id: DEFAULT_STUDENT_ID,
    lesson_id: 'les-107-1',
    completed: true,
    last_watched_at: hoursAgoISO(14),
  },
]

export function createInitialDemoState() {
  return {
    version: 1,
    currentUserId: DEFAULT_STUDENT_ID,
    users: structuredClone(INITIAL_USERS),
    units: structuredClone(INITIAL_UNITS),
    lessons: structuredClone(INITIAL_LESSONS),
    enrollments: structuredClone(INITIAL_ENROLLMENTS),
    progress: structuredClone(INITIAL_PROGRESS),
  }
}

export function formatDuration(seconds) {
  const mins = Math.max(1, Math.round((seconds || 0) / 60))
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h}h ${m}m` : `${h}h`
}
