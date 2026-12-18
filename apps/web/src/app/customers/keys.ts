// Constants for ids and copy keys the screens pass as props: the literal-string lint rule allows them here and keeps the JSX free of bare strings.
export const notices = { saved: 'cur.toast.saved', contactChanged: 'cur.toast.contactChanged', deactivated: 'cur.toast.deactivated' } as const;
export const tabs = { recipients: 'recipients', devices: 'devices', rentals: 'rentals', history: 'history' } as const;
export const serverFields = { email: 'email', legalName: 'legal_name', gstin: 'gstin', employeeId: 'employee_id' } as const;
export const emptyKeys = { customerDevices: 'cur.devices.noneCustomer', recipientDevices: 'cur.devices.none' } as const;
export const headingIds = { billingContact: 'customer-billing-contact', recipientContact: 'recipient-contact' } as const;
