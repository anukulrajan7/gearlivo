import { useContactHistory, useCommand, useCustomer, useCustomerAbilities, useRecipient, useRecipientDevices } from '@gearlivo/sdk/react';
import { Button, DetailLayout, DisabledReason, LoadingSkeleton, PrimaryActionBar, RecordHeader, useT } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { ContactBadge } from '../../../../../app/customers/contact-badge.tsx';
import { ContactChangeDialog } from '../../../../../app/customers/contact-change-dialog.tsx';
import { ContactHistoryTable } from '../../../../../app/customers/contact-history.tsx';
import { ContactCard, DevicesTable } from '../../../../../app/customers/customer-sections.tsx';
import { DeactivateDialog } from '../../../../../app/customers/deactivate-dialog.tsx';
import { RecipientDialog } from '../../../../../app/customers/recipient-dialog.tsx';
import { Freshness } from '../../../../../app/freshness.tsx';
import { requireCanSee } from '../../../../../app/guards.ts';
import { NotAvailable } from '../../../../../app/not-available.tsx';
import { PageCrumbs, useHomeCrumb } from '../../../../../app/page-header.tsx';
import { useAction } from '../../../../../app/use-action.ts';
import { useCommandGate } from '../../../../../app/use-command-gate.ts';
import { emptyKeys, headingIds, notices } from '../../../../../app/customers/keys.ts';

export const Route = createFileRoute('/_app/customers/$customerId/recipients/$recipientId')({
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'customer.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cur', 'cmd']);
  },
  component: RecipientPage,
});

type Dialog = 'change' | 'verify' | 'edit' | 'deactivate';

// CUR-S04: who holds which devices now. The mobile twin is read-only (CUR-040); here the three writes are Change contact, Edit and Deactivate.
function RecipientPage() {
  const t = useT();
  const home = useHomeCrumb();
  const { customerId, recipientId } = Route.useParams();
  const customer = useCustomer(customerId);
  const recipient = useRecipient(recipientId);
  const devices = useRecipientDevices(recipientId);
  const history = useContactHistory('recipient', recipientId);
  const abilities = useCustomerAbilities();
  const changeGate = useCommandGate(useCommand('contact.change.propose'), 'contact.change');
  const manageGate = useCommandGate(useCommand('recipient.update'), 'recipient.manage');
  const reactivate = useAction('recipient.update');
  const reactivateGate = useCommandGate(reactivate.handle, 'recipient.manage');
  const [dialog, setDialog] = useState<Dialog | undefined>(undefined);
  const [notice, setNotice] = useState<string | undefined>(undefined);

  if (recipient.loading || customer.loading) {
    return (
      <DetailLayout variant="stacked">
        <DetailLayout.Header>
          <LoadingSkeleton shape="line" count={3} />
        </DetailLayout.Header>
      </DetailLayout>
    );
  }
  const record = recipient.data;
  // A recipient of another customer reads as missing, the same as a record that does not exist (CUR-031).
  if (record === undefined || (record.customerId !== null && record.customerId !== customerId)) return <NotAvailable variant="404" />;
  const active = history.data.active;
  const pending = history.data.pending;
  const name = record.displayName ?? t('cur.recipient.nameMissing');

  async function reactivateNow(): Promise<void> {
    if (record === undefined || record.rowVersion === null) return;
    const outcome = await reactivate.run({ recipient_id: record.id, expected_version: record.rowVersion, status: 'active' });
    if (outcome.kind === 'committed') setNotice(notices.saved);
  }

  return (
    <>
      <DetailLayout>
        <DetailLayout.Header>
          <RecordHeader>
            <PageCrumbs
              crumbs={[home, { label: t('cur.nav.customers'), to: '/customers' }, { label: customer.data?.legalName ?? '' }, { label: name }]}
            />
            {record.employeeId === null ? null : <RecordHeader.Identifier>{t('cur.recipient.employeeLine', { id: record.employeeId })}</RecordHeader.Identifier>}
            <RecordHeader.Title>{name}</RecordHeader.Title>
            <RecordHeader.State>
              <ContactBadge labelKey={record.active ? 'cur.recipient.active' : 'cur.recipient.inactive'} />
            </RecordHeader.State>
            <RecordHeader.Meta>
              <Link to="/customers/$customerId" params={{ customerId }} className="text-link underline">
                {customer.data?.legalName ?? record.customerName ?? ''}
              </Link>
              <Freshness />
            </RecordHeader.Meta>
            <RecordHeader.Actions>
              <PrimaryActionBar variant="inline-top">
                {abilities.changeContact ? (
                  <PrimaryActionBar.Reason disabled={changeGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <PrimaryActionBar.Primary
                        onClick={() => {
                          setDialog(active === undefined && pending !== undefined ? 'verify' : 'change');
                        }}
                      >
                        {t('cur.change.title')}
                      </PrimaryActionBar.Primary>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{changeGate.reasonKey === undefined ? '' : t(changeGate.reasonKey)}</DisabledReason.Text>
                  </PrimaryActionBar.Reason>
                ) : null}
                {abilities.manageRecipient ? (
                  <DisabledReason variant="summary" disabled={manageGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDialog('edit');
                        }}
                      >
                        {t('cur.recipient.edit')}
                      </Button>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{manageGate.reasonKey === undefined ? '' : t(manageGate.reasonKey)}</DisabledReason.Text>
                  </DisabledReason>
                ) : null}
                {abilities.manageRecipient && record.active ? (
                  <DisabledReason variant="summary" disabled={manageGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDialog('deactivate');
                        }}
                      >
                        {t('cur.deactivate.action')}
                      </Button>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{manageGate.reasonKey === undefined ? '' : t(manageGate.reasonKey)}</DisabledReason.Text>
                  </DisabledReason>
                ) : null}
                {abilities.manageRecipient && !record.active ? (
                  <DisabledReason variant="summary" disabled={reactivateGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <Button
                        variant="outline"
                        onClick={() => {
                          void reactivateNow();
                        }}
                      >
                        {t('cur.recipient.reactivate')}
                      </Button>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{reactivateGate.reasonKey === undefined ? '' : t(reactivateGate.reasonKey)}</DisabledReason.Text>
                  </DisabledReason>
                ) : null}
              </PrimaryActionBar>
              <div role="status" aria-live="polite" className="text-body">
                {notice === undefined ? '' : t(notice, { name })}
              </div>
            </RecordHeader.Actions>
          </RecordHeader>
        </DetailLayout.Header>
        <DetailLayout.Side className="lg:col-start-2 lg:row-start-2">
          <ContactCard headingId={headingIds.recipientContact} heading={t('cur.recipient.contactHeading')} active={active} phoneNote />
          <section aria-labelledby="recipient-address" className="flex flex-col gap-2">
            <h2 id="recipient-address" className="text-title-section">
              {t('cur.recipient.address')}
            </h2>
            <p className="text-body">
              {customer.data?.addresses.find((address) => address.id === record.deliveryAddressId)?.label ?? t('cur.recipient.noAddress')}
            </p>
          </section>
        </DetailLayout.Side>
        <DetailLayout.Main className="lg:col-start-1 lg:row-start-2">
          <section aria-labelledby="recipient-devices" className="flex flex-col gap-2">
            <h2 id="recipient-devices" className="text-title-section">
              {t('cur.recipient.devicesHeading')}
            </h2>
            <DevicesTable devices={devices.data} loading={devices.loading} emptyKey={emptyKeys.recipientDevices} withRecipient={false} />
          </section>
          <section aria-labelledby="recipient-history" className="flex flex-col gap-2">
            <h2 id="recipient-history" className="text-title-section">
              {t('cur.tab.history')}
            </h2>
            <ContactHistoryTable
              ownerKind="recipient"
              ownerId={recipientId}
              history={history.data}
              loading={history.loading}
              canChange={abilities.changeContact}
              onEnterCode={() => {
                setDialog('verify');
              }}
            />
          </section>
        </DetailLayout.Main>
      </DetailLayout>
      {dialog === 'change' || dialog === 'verify' ? (
        <ContactChangeDialog
          ownerKind="recipient"
          ownerId={recipientId}
          ownerRowVersion={record.rowVersion}
          customerName={customer.data?.legalName ?? ''}
          initialStep={dialog === 'verify' ? 'verify' : 'form'}
          later={false}
          onClose={() => {
            setDialog(undefined);
          }}
          onDone={setNotice}
        />
      ) : null}
      {dialog === 'edit' ? (
        <RecipientDialog
          customerId={customerId}
          addresses={customer.data?.addresses ?? []}
          recipient={record}
          phone={active?.phone ?? null}
          onClose={() => {
            setDialog(undefined);
          }}
          onSaved={() => {
            setNotice(notices.saved);
            setDialog(undefined);
          }}
        />
      ) : null}
      {dialog === 'deactivate' ? (
        <DeactivateDialog
          recipient={record}
          devices={devices.data}
          devicesLoading={devices.loading}
          onClose={() => {
            setDialog(undefined);
          }}
          onDeactivated={() => {
            setNotice(notices.deactivated);
          }}
        />
      ) : null}
    </>
  );
}
