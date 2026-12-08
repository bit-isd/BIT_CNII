/**
 * Initial content for the BIT–CNII 2026 event. Everything here is editable from the admin portal
 * after seeding; the seed only inserts records that do not already exist (idempotent).
 *
 * Content rule: only facts supplied in the project brief are stated. No legal provisions, penalties,
 * contact details or endorsements are invented. Contact fields are intentionally left empty.
 */

export const EVENT_SLUG = 'bit-cnii-2026';

export const EVENT_SEED = {
  slug: EVENT_SLUG,
  isCurrent: true,
  title: 'Strategic Stakeholder Engagement Meeting on Critical National Information Infrastructure (CNII) Protection',
  shortTitle: 'BIT–CNII 2026',
  theme: "Securing Ogun State's Digital Assets & Bolstering National Cybersecurity Resilience",
  description:
    'A strategic engagement convening government institutions, security agencies, local councils, infrastructure owners and ' +
    'other stakeholders to strengthen the protection of Critical National Information Infrastructure (CNII) in Ogun State.',
  organisers: 'Ogun State Bureau of Information Technology (BIT) and the Nigerian Communications Commission (NCC)',
  hostStatement: 'Hosted by the Ogun State Bureau of Information Technology (BIT) in collaboration with the Nigerian Communications Commission (NCC)',
  participationNote: 'Participation is strictly by invitation.',
  venueName: 'Ogun TechHub Main Hall',
  venueAddress: 'Along Kobape Road, Abeokuta, Ogun State, Nigeria',
  venueDirections: null as string | null,
  venueMapUrl: 'https://www.google.com/maps/search/?api=1&query=Ogun+TechHub+Kobape+Road+Abeokuta',
  timezone: 'Africa/Lagos',
  // Africa/Lagos is UTC+01:00 all year (no daylight saving).
  arrivalAt: new Date('2026-12-21T09:30:00+01:00'),
  startsAt: new Date('2026-12-21T10:00:00+01:00'),
  endsAt: new Date('2026-12-21T14:15:00+01:00'),
  registrationPrefix: 'BITCNII26',
};

export const EVENT_CONTENT = {
  about: {
    heading: 'About the Event',
    body:
      'The Ogun State Bureau of Information Technology (BIT), in collaboration with the Nigerian Communications Commission (NCC), ' +
      'is convening a Strategic Stakeholder Engagement Meeting on the protection of Critical National Information Infrastructure (CNII). ' +
      'The meeting brings together the institutions that own, operate, regulate, secure and depend on the digital infrastructure that ' +
      'underpins public services and the economy in Ogun State.',
  },
  background: {
    heading: 'Event Background & Legislative Framework',
    intro:
      'Critical information infrastructure — telecommunications networks, fibre routes, base stations, data centres and the systems ' +
      'that run on them — supports government services, security operations, commerce and daily life. Disruption to these assets, ' +
      'whether through vandalism, theft or cyber attack, affects everyone who depends on them.',
    presidentialDirective: {
      title: 'Presidential Directive',
      body:
        'The meeting follows the signing of the Designation and Protection of Critical National Information Infrastructure Order, 2024 ' +
        '(Gazette No. 107, Vol. 111) by President Bola Ahmed Tinubu on June 24, 2024. The Order designates specified digital ' +
        'infrastructure as Critical National Information Infrastructure, placing its protection on a formal legal footing. Wilful damage ' +
        'to designated infrastructure carries legal consequences; participants are encouraged to consult the gazetted Order for its ' +
        'exact provisions.',
    },
    policyAlignment: {
      title: 'National Policy Alignment',
      body:
        "The engagement aligns with Nigeria's National Digital Economy Policy and Strategy (NDEPS 2020–2030), in particular:",
      pillars: [
        {
          name: 'Pillar 3: Solid Infrastructure',
          description: 'Ensuring the physical digital infrastructure on which the digital economy depends is deployed, available and protected.',
        },
        {
          name: 'Pillar 6: Soft Infrastructure',
          description: 'Building the trust, security and governance frameworks that make the digital economy safe and resilient.',
        },
      ],
    },
    coreMandate: {
      title: 'Core Mandate',
      intro: 'The meeting aims to:',
      points: [
        'Examine the operational guidelines of the Critical National Infrastructure Protection Plan (CNIIPP).',
        'Conduct threat impact assessments led by the Nigerian Communications Commission (NCC).',
        'Encourage cooperation between government institutions, security agencies, local councils and private infrastructure owners.',
        'Develop actionable strategies for CNII protection in Ogun State.',
      ],
    },
  },
  objectives: [
    { icon: 'BookOpen', title: 'CNII Awareness & Understanding', description: 'Build a shared understanding of what CNII is, why it matters and the obligations that come with its designation.' },
    { icon: 'Radar', title: 'Critical Infrastructure Threat Assessment', description: 'Review the threats facing critical information infrastructure in Ogun State and their potential impact.' },
    { icon: 'ShieldCheck', title: 'Digital Asset Protection', description: "Identify practical measures to protect the State's digital assets from physical and cyber threats." },
    { icon: 'Handshake', title: 'Inter-Agency Collaboration', description: 'Strengthen coordination between government, security agencies, local councils and infrastructure owners.' },
    { icon: 'Activity', title: 'Cybersecurity Resilience', description: 'Improve the ability to prevent, withstand and recover quickly from incidents affecting critical systems.' },
    { icon: 'ClipboardList', title: 'Action Plan Development', description: 'Agree on actionable strategies and responsibilities for CNII protection across the State.' },
  ],
  stakeholders: [
    { icon: 'Landmark', title: 'State Ministries, Departments and Agencies' },
    { icon: 'Building2', title: 'Local Government Authorities' },
    { icon: 'Home', title: "Community and Estate Landlords' Associations" },
    { icon: 'Siren', title: 'Security and Emergency Agencies' },
    { icon: 'Flag', title: 'Federal Government and State Leadership' },
    { icon: 'RadioTower', title: 'Telecom Operators and Infrastructure Owners' },
    { icon: 'Wifi', title: 'Internet Service Providers' },
    { icon: 'GraduationCap', title: 'Academia and Research Institutions' },
    { icon: 'Newspaper', title: 'Media Organisations' },
  ],
};

export const REGISTRATION_SETTINGS_SEED = {
  registrationEnabled: true,
  closedMessage:
    'Online registration for this event is currently closed. If you have received an invitation, please contact the organisers.',
  dedupeByEmail: true,
  dedupeByPhone: true,
  confirmationMessage:
    'Thank you for registering. Please keep your registration number and present your digital badge (QR code) at the ' +
    'registration desk on arrival.',
  privacyNotice:
    'The information you provide is collected by the Ogun State Bureau of Information Technology (BIT) solely to manage your ' +
    'registration and attendance at this event, including badge generation, check-in and attendance reporting. It is accessible ' +
    'only to authorised event administrators of BIT and the event organising team, and will not be sold or used for unrelated ' +
    'purposes. To ask about, correct or delete your information, contact the organisers using the event contact details.',
  privacyPolicy:
    'Privacy Policy — BIT–CNII 2026 Event Registration\n\n' +
    '1. Data controller: Ogun State Bureau of Information Technology (BIT).\n\n' +
    '2. Information collected: title, name, designation, organisation, stakeholder sector, LGA, phone number and (optionally) email address.\n\n' +
    '3. Purpose: managing invitations, registration, event-day check-in, communication about this event and aggregate attendance reporting.\n\n' +
    '4. Lawful basis: processing is carried out for the organisation of an official public-sector engagement, in line with the Nigeria Data Protection Act 2023.\n\n' +
    '5. Access: only authorised administrators, under role-based access controls, can access participant records. Access is logged.\n\n' +
    '6. Retention: records are retained only as long as needed for the event and its official reporting, after which they are archived or deleted.\n\n' +
    '7. Your rights: you may request access to, correction of, or deletion of your information by contacting the organisers.\n\n' +
    'Administrators: review and update this policy text from Event Settings before publishing.',
};

export const AGENDA_SEED: { startTime: string; endTime: string; title: string; responsible: string; kind: 'SESSION' | 'CEREMONY' | 'BREAK' | 'KEYNOTE' | 'NETWORKING' }[] = [
  { startTime: '09:30', endTime: '10:00', title: 'Arrival, Guest Reception & Digital Registration', responsible: 'All Attendees & Protocol Team', kind: 'NETWORKING' },
  { startTime: '10:00', endTime: '10:05', title: 'National Anthem', responsible: 'All', kind: 'CEREMONY' },
  { startTime: '10:05', endTime: '10:10', title: 'Ogun State Anthem (ISEYA)', responsible: 'All', kind: 'CEREMONY' },
  { startTime: '10:10', endTime: '10:20', title: 'Welcome Address', responsible: 'Mr. Dayo Abiodun (Special Adviser on ICT)', kind: 'SESSION' },
  { startTime: '10:20', endTime: '10:25', title: 'Ground Rules & Programme Introduction', responsible: 'Event Moderator', kind: 'SESSION' },
  { startTime: '10:25', endTime: '10:35', title: 'Goodwill Messages', responsible: 'SA on Security & Director of ISD', kind: 'SESSION' },
  { startTime: '10:35', endTime: '10:45', title: 'Keynote Address', responsible: 'Nigerian Communications Commission (NCC)', kind: 'KEYNOTE' },
  { startTime: '10:45', endTime: '10:55', title: 'Official Flag-off & Opening Address', responsible: 'Executive Governor of Ogun State', kind: 'KEYNOTE' },
  { startTime: '10:55', endTime: '11:00', title: 'Executive VIP Photo Session', responsible: 'Governor, NCC Delegation & Dignitaries', kind: 'CEREMONY' },
  { startTime: '11:00', endTime: '11:15', title: 'Morning Tea Break & Networking', responsible: 'All', kind: 'BREAK' },
  { startTime: '11:15', endTime: '12:15', title: 'Technical Presentation: Understanding CNII – Assessment, Impact and Strategies', responsible: 'NCC Technical Facilitators', kind: 'KEYNOTE' },
  { startTime: '12:15', endTime: '12:20', title: 'Recess', responsible: 'All', kind: 'BREAK' },
  { startTime: '12:20', endTime: '13:20', title: 'Technical Breakout Sessions: Deliberations & Action Plan Formulation', responsible: 'All Stakeholders & Working Clusters', kind: 'SESSION' },
  { startTime: '13:20', endTime: '13:35', title: 'Cluster Rapporteurs Presentation & Strategy Synthesis', responsible: 'Cluster Rapporteurs', kind: 'SESSION' },
  { startTime: '13:35', endTime: '13:50', title: 'Interactive Question & Answer Session', responsible: 'All Attendees & Panel', kind: 'SESSION' },
  { startTime: '13:50', endTime: '14:00', title: 'Vote of Thanks & Closing Remarks', responsible: 'Mrs. Olatundun Adekunte (Director, IT SRPR)', kind: 'CEREMONY' },
  { startTime: '14:00', endTime: '14:15', title: 'Official Lunch, Networking & Departure', responsible: 'All', kind: 'NETWORKING' },
];

type OptionSeed = string | { label: string; requiresDetail?: boolean; code?: string };

export const LOOKUP_SEED: {
  code: string;
  name: string;
  description: string;
  kind: 'TITLE' | 'SECTOR' | 'LGA' | 'ORGANISATION' | 'DESIGNATION' | 'OTHER';
  isSystem: boolean;
  options: OptionSeed[];
}[] = [
  {
    code: 'TITLE',
    name: 'Titles',
    description: 'Honorific shown before the participant name.',
    kind: 'TITLE',
    isSystem: true,
    options: ['Mr.', 'Mrs.', 'Miss.', 'Dr.', 'Prof.', 'Engr.', { label: 'Other', requiresDetail: true, code: 'OTHER' }],
  },
  {
    code: 'SECTOR',
    name: 'Stakeholder Sectors',
    description: 'Stakeholder sector selected on the registration form.',
    kind: 'SECTOR',
    isSystem: true,
    options: [
      'State Ministry / Agency (MDA)',
      'Local Government Administration (LGA)',
      'Community & Estate Landlords Association',
      'Security Agency / Law Enforcement',
      'Telecom Operator / Infrastructure Owner / ISP',
      'Academia / Research Institution / Media',
      'Federal Government / Federal Agency',
      { label: 'Other', requiresDetail: true, code: 'OTHER' },
    ],
  },
  {
    code: 'LGA',
    name: 'Ogun State LGAs',
    description: 'Local Government Areas of Ogun State.',
    kind: 'LGA',
    isSystem: true,
    options: [
      'Abeokuta North', 'Abeokuta South', 'Ado-Odo/Ota', 'Egbado North (Yewa North)', 'Egbado South (Yewa South)',
      'Ewekoro', 'Ifo', 'Ijebu East', 'Ijebu North', 'Ijebu North East', 'Ijebu Ode', 'Ikenne', 'Imeko Afon', 'Ipokia',
      'Obafemi Owode', 'Odogbolu', 'Odeda', 'Ogun Waterside', 'Remo North', 'Sagamu',
      { label: 'Not Applicable', code: 'NA' },
      { label: 'State-wide', code: 'STATEWIDE' },
    ],
  },
  {
    code: 'MDA',
    name: 'State Ministries, Departments & Agencies',
    description: 'Ogun State MDAs. Add the official list from the admin portal.',
    kind: 'ORGANISATION',
    isSystem: false,
    options: ['Ogun State Bureau of Information Technology (BIT)'],
  },
  {
    code: 'FEDERAL_AGENCY',
    name: 'Federal Agencies',
    description: 'Federal ministries, departments and agencies.',
    kind: 'ORGANISATION',
    isSystem: false,
    options: ['Nigerian Communications Commission (NCC)'],
  },
  {
    code: 'SECURITY_AGENCY',
    name: 'Security Agencies',
    description: 'Security, law-enforcement and emergency agencies.',
    kind: 'ORGANISATION',
    isSystem: false,
    options: [
      'Nigeria Police Force',
      'Department of State Services (DSS)',
      'Nigeria Security and Civil Defence Corps (NSCDC)',
      'Nigerian Army',
    ],
  },
  {
    code: 'PRIVATE_ORGANISATION',
    name: 'Private-Sector Organisations',
    description: 'Telecom operators, infrastructure owners, ISPs and other companies.',
    kind: 'ORGANISATION',
    isSystem: false,
    options: ['MTN Nigeria', 'Airtel Nigeria', 'Globacom', '9mobile'],
  },
  {
    code: 'ACADEMIC_INSTITUTION',
    name: 'Academic Institutions',
    description: 'Universities, polytechnics and research institutions.',
    kind: 'ORGANISATION',
    isSystem: false,
    options: [
      'Federal University of Agriculture, Abeokuta (FUNAAB)',
      'Olabisi Onabanjo University (OOU)',
      'Tai Solarin University of Education (TASUED)',
      'Moshood Abiola Polytechnic (MAPOLY)',
    ],
  },
  {
    code: 'DESIGNATION',
    name: 'Designations',
    description: 'Suggested job titles offered as the participant types their designation.',
    kind: 'DESIGNATION',
    isSystem: false,
    options: [
      'Commissioner', 'Special Adviser', 'Permanent Secretary', 'Director', 'Deputy Director', 'Assistant Director',
      'Chairman', 'Head of ICT', 'Network Engineer', 'Security Officer', 'Researcher', 'Journalist',
    ],
  },
];

export const DEFAULT_SYSTEM_SETTINGS: Record<string, unknown> = {
  'uploads.maxSizeMb': 20,
  'uploads.allowedExtensions': ['pdf', 'ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx'],
};
