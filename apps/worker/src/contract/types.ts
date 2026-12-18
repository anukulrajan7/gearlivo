export interface ContractLine {
  businessId: string;
  model: string;
  serial: string;
  recipient: string | undefined;
  startOn: string;
  endOn: string;
  rateBasis: string | undefined;
  ratePaise: bigint | undefined;
  periods: number | undefined;
  subtotalPaise: bigint | undefined;
  depositPaise: bigint | undefined;
}

// Everything the PDF states, read in one transaction. Dates are organization calendar dates (STD-DB-23); money is integer paise.
export interface ContractData {
  orgName: string;
  rentalId: string;
  customerName: string;
  customerGstin: string | undefined;
  customerAddress: string | undefined;
  rateBasis: string;
  startOn: string;
  endOn: string;
  lines: ContractLine[];
  totalPaise: bigint;
  depositPaise: bigint;
  accepted: false;
}

export interface ContractRef {
  orgId: string;
  rentalId: string;
  termsVersion: string;
}
