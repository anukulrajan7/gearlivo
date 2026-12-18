// SA-072: the owning screen of each type's step, with the permission that opens it and the label of the link. No route here completes an action itself.
export const ActionStepRoutes = {
  handover: { permission: 'handover.scanOut', labelKey: 'sa.detail.openHandover' },
  return: { permission: 'return.scanIn', labelKey: 'sa.detail.openReturn' },
  inspection: { permission: 'inspection.record', labelKey: 'sa.detail.openInspection' },
} as const;
