import { useContactHistory, useCustomer, useCustomerAbilities, useCustomerDevices, useCustomerRecipients, useCommand, useMoneyAbilities, useRentals } from '@gearlivo/sdk/react';
import { Alert, Button, DetailLayout, DisabledReason, LoadingSkeleton, PrimaryActionBar, RecordHeader, Tabs, TabsContent, TabsList, TabsTrigger, useT } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { searchText } from '../../../../app/asset-search.ts';
import { ContactChangeDialog } from '../../../../app/customers/contact-change-dialog.tsx';
import { ContactHistoryTable } from '../../../../app/customers/contact-history.tsx';
import { AddressBlock, ContactCard, DeliveryAddresses, DevicesTable, RecipientsTable, RentalsTable } from '../../../../app/customers/customer-sections.tsx';
import { RecipientDialog } from '../../../../app/customers/recipient-dialog.tsx';
import { Freshness } from '../../../../app/freshness.tsx';
import { requireCanSee } from '../../../../app/guards.ts';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageCrumbs, useHomeCrumb } from '../../../../app/page-header.tsx';
import { useCommandGate } from '../../../../app/use-command-gate.ts';
import { emptyKeys, headingIds, notices, tabs } from '../../../../app/customers/keys.ts';

export const Route = createFileRoute('/_app/customers/$customerId/')({
  validateSearch: z.object({ verify: searchText }),
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'customer.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cur', 'cmd', 'rf']);
  },
  component: CustomerDetailPage,
});

type Dialog =
  | { readonly kind: 'contact'; readonly step: 'form' | 'verify'; readonly ownerKind: 'customer' | 'recipient'; readonly ownerId: string; readonly later: boolean }
  | { readonly kind: 'recipient' };

// CUR-S02: the whole picture of one paying business. Everything reads from the replica; every write is a command and online-only (CUR-040).
function CustomerDetailPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const { customerId } = Route.useParams();
  const search = Route.useSearch();
  const customer = useCustomer(customerId);
  const recipients = useCustomerRecipients(customerId);
  const devices = useCustomerDevices(customerId);
  const rentals = useRentals({ customerId });
  const history = useContactHistory('customer', customerId);
  const abilities = useCustomerAbilities();
  const money = useMoneyAbilities();
  const changeGate = useCommandGate(useCommand('contact.change.propose'), 'contact.change');
  const recipientGate = useCommandGate(useCommand('recipient.create'), 'recipient.manage');
  const editGate = useCommandGate(useCommand('customer.update'), 'customer.manage');
  const [dialog, setDialog] = useState<Dialog | undefined>(
    search.verify === '1' ? { kind: 'contact', step: 'verify', ownerKind: 'customer', ownerId: customerId, later: true } : undefined,
  );
  const [notice, setNotice] = useState<string | undefined>(undefined);

  if (customer.loading) {
    return (
      <DetailLayout variant="stacked">
        <DetailLayout.Header>
          <LoadingSkeleton shape="line" count={3} />
        </DetailLayout.Header>
      </DetailLayout>
    );
  }
  const record = customer.data;
  if (record === undefined) return <NotAvailable variant="404" />;
  const active = history.data.active;
  const pending = history.data.pending;

  function close(): void {
    setDialog(undefined);
    if (search.verify !== undefined) void navigate({ search: {}, replace: true });
  }

  const changeLabel = active === undefined && pending !== undefined ? t('cur.verify.verify') : t('cur.change.title');
  return (
    <>
      <DetailLayout>
        <DetailLayout.Header>
          <RecordHeader>
            <PageCrumbs crumbs={[home, { label: t('cur.nav.customers'), to: '/customers' }, { label: record.legalName }]} />
            {record.gstin === null ? null : <RecordHeader.Identifier>{t('cur.detail.gstin', { gstin: record.gstin })}</RecordHeader.Identifier>}
            <RecordHeader.Title>{record.legalName}</RecordHeader.Title>
            <RecordHeader.Meta>
              <span>{t('cur.detail.devicesOut', { count: record.devicesOut })}</span>
              <Freshness />
            </RecordHeader.Meta>
            <RecordHeader.Actions>
              <PrimaryActionBar variant="inline-top">
                {money.readLedger ? (
                  <Button variant="outline" asChild>
                    <Link to="/finance/customers/$customerId" params={{ customerId }}>
                      {t('rf.statement.title')}
                    </Link>
                  </Button>
                ) : null}
                {abilities.changeContact ? (
                  <PrimaryActionBar.Reason disabled={changeGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <PrimaryActionBar.Primary
                        onClick={() => {
                          setDialog({ kind: 'contact', step: active === undefined && pending !== undefined ? 'verify' : 'form', ownerKind: 'customer', ownerId: customerId, later: false });
                        }}
                      >
                        {changeLabel}
                      </PrimaryActionBar.Primary>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{changeGate.reasonKey === undefined ? '' : t(changeGate.reasonKey)}</DisabledReason.Text>
                  </PrimaryActionBar.Reason>
                ) : null}
                {abilities.manageCustomer ? (
                  <DisabledReason variant="summary" disabled={editGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <Button variant="outline" asChild>
                        <Link to="/customers/$customerId/edit" params={{ customerId }}>
                          {t('cur.detail.edit')}
                        </Link>
                      </Button>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{editGate.reasonKey === undefined ? '' : t(editGate.reasonKey)}</DisabledReason.Text>
                  </DisabledReason>
                ) : null}
                {abilities.manageRecipient ? (
                  <DisabledReason variant="summary" disabled={recipientGate.reasonKey !== undefined}>
                    <DisabledReason.Target>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDialog({ kind: 'recipient' });
                        }}
                      >
                        {t('cur.recipient.add')}
                      </Button>
                    </DisabledReason.Target>
                    <DisabledReason.Text>{recipientGate.reasonKey === undefined ? '' : t(recipientGate.reasonKey)}</DisabledReason.Text>
                  </DisabledReason>
                ) : null}
              </PrimaryActionBar>
              <div role="status" aria-live="polite" className="text-body">
                {notice === undefined ? '' : t(notice)}
              </div>
            </RecordHeader.Actions>
          </RecordHeader>
          {record.hasVerifiedContact || history.loading ? null : (
            <Alert variant="warning" role="status" className="mt-4">
              {t('cur.contact.noneBanner')}
            </Alert>
          )}
        </DetailLayout.Header>
        <DetailLayout.Side className="lg:col-start-2 lg:row-start-2">
          <ContactCard headingId={headingIds.billingContact} heading={t('cur.form.billingContact')} active={active} phoneNote />
          <section aria-labelledby="customer-billing-address" className="flex flex-col gap-2">
            <h2 id="customer-billing-address" className="text-title-section">
              {t('cur.form.billingAddress')}
            </h2>
            {record.billingAddress === null ? <p className="text-body text-muted-foreground">{t('cur.detail.noAddress')}</p> : <AddressBlock {...record.billingAddress} />}
          </section>
          <section aria-labelledby="customer-delivery-addresses" className="flex flex-col gap-2">
            <h2 id="customer-delivery-addresses" className="text-title-section">
              {t('cur.form.addresses')}
            </h2>
            {record.addresses.some((address) => !address.retired) ? <DeliveryAddresses addresses={record.addresses} /> : <p className="text-body text-muted-foreground">{t('cur.detail.noAddress')}</p>}
          </section>
        </DetailLayout.Side>
        <DetailLayout.Main className="lg:col-start-1 lg:row-start-2">
          <Tabs defaultValue={tabs.recipients}>
            <TabsList aria-label={t('cur.detail.sections')}>
              <TabsTrigger value={tabs.recipients}>{t('cur.tab.recipients')}</TabsTrigger>
              <TabsTrigger value={tabs.devices}>{t('cur.tab.devices')}</TabsTrigger>
              <TabsTrigger value={tabs.rentals}>{t('cur.tab.rentals')}</TabsTrigger>
              <TabsTrigger value={tabs.history}>{t('cur.tab.history')}</TabsTrigger>
            </TabsList>
            <TabsContent value={tabs.recipients}>
              <RecipientsTable customerId={customerId} recipients={recipients.data} loading={recipients.loading} />
            </TabsContent>
            <TabsContent value={tabs.devices}>
              <DevicesTable devices={devices.data} loading={devices.loading} emptyKey={emptyKeys.customerDevices} withRecipient />
            </TabsContent>
            <TabsContent value={tabs.rentals}>
              <RentalsTable rentals={rentals.data} loading={rentals.loading} />
            </TabsContent>
            <TabsContent value={tabs.history}>
              <ContactHistoryTable
                ownerKind="customer"
                ownerId={customerId}
                history={history.data}
                loading={history.loading}
                canChange={abilities.changeContact}
                onEnterCode={() => {
                  setDialog({ kind: 'contact', step: 'verify', ownerKind: 'customer', ownerId: customerId, later: false });
                }}
              />
            </TabsContent>
          </Tabs>
        </DetailLayout.Main>
      </DetailLayout>
      {dialog?.kind === 'contact' ? (
        <ContactChangeDialog
          ownerKind={dialog.ownerKind}
          ownerId={dialog.ownerId}
          ownerRowVersion={dialog.ownerKind === 'customer' ? record.rowVersion : (recipients.data.find((item) => item.id === dialog.ownerId)?.rowVersion ?? null)}
          customerName={record.legalName}
          initialStep={dialog.step}
          later={dialog.later}
          onClose={close}
          onDone={setNotice}
        />
      ) : null}
      {dialog?.kind === 'recipient' ? (
        <RecipientDialog
          customerId={customerId}
          addresses={record.addresses}
          onClose={close}
          onSaved={(result) => {
            setNotice(notices.saved);
            setDialog({ kind: 'contact', step: 'verify', ownerKind: 'recipient', ownerId: result.recipientId, later: true });
          }}
        />
      ) : null}
    </>
  );
}
