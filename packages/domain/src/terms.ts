// GP-035, GP-036, GP-OQ-11, GP-OQ-14: one platform terms template, English only, versioned by release. A rental pins its version at reserve (S2-T6),
// so a later template never changes an issued contract. Per-organization editing is CFG-02 (P1). Pure: no clock, no I/O.

export const TERMS_PLACEHOLDERS = ['org_name', 'customer_name', 'start_on', 'end_on', 'deposit', 'line_count'] as const;
export type TermsPlaceholder = (typeof TERMS_PLACEHOLDERS)[number];

export interface TermsClause {
  heading: string;
  body: string;
}

export interface TermsTemplate {
  version: string;
  title: string;
  clauses: readonly TermsClause[];
}

export type TermsValues = Readonly<Record<TermsPlaceholder, string>>;

// DRAFT: legal review pending (PLAN H-40)
export const TERMS_V1: TermsTemplate = {
  version: 'terms-2026-12',
  title: 'Equipment rental terms',
  clauses: [
    {
      heading: '1. Parties and equipment',
      body: '{{org_name}} (the lessor) rents the {{line_count}} device(s) listed in this contract to {{customer_name}} (the customer). Each device is identified by its asset ID and serial number.',
    },
    {
      heading: '2. Rental period',
      body: 'The rental runs from {{start_on}} to {{end_on}}, both days included. Charges are billed for each period at the rate shown for the device.',
    },
    {
      heading: '3. Deposit',
      body: 'The customer pays an expected deposit of {{deposit}}. The lessor holds it against loss, damage or unpaid charges and returns the rest after the devices are received and checked.',
    },
    {
      heading: '4. Care and use',
      body: 'The customer keeps each device safe, uses it for normal business work, does not lend or sell it, and does not open, modify or remove asset labels.',
    },
    {
      heading: '5. Loss and damage',
      body: 'The customer tells the lessor at once about loss, theft or damage. The customer is responsible for repair or replacement cost that is not normal wear.',
    },
    {
      heading: '6. Return',
      body: 'The customer returns every device, with its accessories, by the end date. A late return can attract the late fee that applies to the device.',
    },
    {
      heading: '7. Acceptance',
      body: 'The first recipient who acknowledges a handover accepts these terms for the customer. This contract shows who accepted and when.',
    },
  ],
};

const TEMPLATES: Readonly<Record<string, TermsTemplate>> = { [TERMS_V1.version]: TERMS_V1 };

export function termsTemplateFor(version: string): TermsTemplate | undefined {
  return TEMPLATES[version];
}

/** Replaces every `{{key}}` with its value. Values are inserted as plain text; the caller escapes for its output format. */
export function fillTerms(text: string, values: TermsValues): string {
  return text.replace(/\{\{([a-z_]+)\}\}/g, (whole, key: string) => (Object.hasOwn(values, key) ? values[key as TermsPlaceholder] : whole));
}
