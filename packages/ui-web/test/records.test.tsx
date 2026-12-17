import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import {
  Button,
  ConfirmDangerous,
  DetailLayout,
  DisabledReason,
  Input,
  Label,
  PrimaryActionBar,
  RecordHeader,
  StateBadge,
} from '../src/index.ts';
import { axeViolations, expectAxeClean, loadI18n, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

function header(queued: boolean) {
  return (
    <RecordHeader variant="asset">
      <RecordHeader.Breadcrumb
        items={[
          { label: 'Assets', href: '/assets' },
          { label: 'Models', href: '/assets/models' },
          { label: 'GL-LT-00231' },
        ]}
      />
      <RecordHeader.Identifier>GL-LT-00231</RecordHeader.Identifier>
      <RecordHeader.Title>Dell Latitude 5440</RecordHeader.Title>
      <RecordHeader.State>
        <StateBadge group="assetDerived" value="reserved" />
      </RecordHeader.State>
      <RecordHeader.Meta>With Acme Pvt Ltd</RecordHeader.Meta>
      {queued ? <RecordHeader.Queued status="queued" /> : null}
    </RecordHeader>
  );
}

describe('RecordHeader', () => {
  it('DST-021: a queued command shows the server state plus "Saved on this phone", never the intended state', () => {
    renderUi(header(true), i18n);
    expect(screen.getByText('Reserved')).toBeInTheDocument();
    expect(document.querySelector('[data-status-chip]')).toHaveTextContent('Saved on this phone');
    expect(screen.queryByText('Out')).toBeNull();
  });

  it('DST-021: the state badge inside the header uses the header context and the title is the h1', () => {
    renderUi(header(false), i18n);
    expect(document.querySelector('[data-state-badge]')).toHaveAttribute('data-appearance', 'subtle');
    expect(screen.getByRole('heading', { level: 1, name: 'Dell Latitude 5440' })).toBeInTheDocument();
  });

  it('DST-090: the breadcrumb is a nav named "Breadcrumb" above the title and the last crumb is not a link', () => {
    renderUi(header(false), i18n);
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const title = screen.getByRole('heading', { level: 1 });
    expect(nav.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Assets', 'Models']);
    expect(within(nav).getByText('GL-LT-00231')).toHaveAttribute('aria-current', 'page');
  });

  it('DS-037: RecordHeader, loading and populated, is axe clean in light and dark', async () => {
    const { container } = renderUi(header(true), i18n);
    await expectAxeClean(container);
    const loading = renderUi(<RecordHeader loading />, i18n);
    await expectAxeClean(loading.container);
  });
});

describe('DetailLayout', () => {
  it('DST-014: slots land in the landmarks (main, aside), the layout is two-pane from lg and centred at the 1440 px list width', async () => {
    const { container } = renderUi(
      <DetailLayout variant="two-pane">
        <DetailLayout.Header>head</DetailLayout.Header>
        <DetailLayout.Main as="main">main content</DetailLayout.Main>
        <DetailLayout.Side>side content</DetailLayout.Side>
        <DetailLayout.History>history</DetailLayout.History>
        <DetailLayout.Footer>foot</DetailLayout.Footer>
      </DetailLayout>,
      i18n,
    );
    expect(within(screen.getByRole('main')).getByText('main content')).toBeInTheDocument();
    expect(within(screen.getByRole('complementary')).getByText('side content')).toBeInTheDocument();
    const root = container.firstElementChild;
    expect(root?.className).toContain('max-w-list');
    expect(root?.className).toContain('mx-auto');
    expect(screen.getByText('main content').parentElement?.className).toContain('lg:grid-cols');
    expect(screen.getByRole('link', { name: 'History' })).toHaveAttribute('href', `#${screen.getByText('history').closest('section')?.id ?? 'x'}`);
    await expectAxeClean(container);
  });

  it('DST-014: Main is a div by default, so inside a shell main there is one main landmark and axe passes', async () => {
    const { container } = renderUi(
      <main>
        <DetailLayout>
          <DetailLayout.Main>main content</DetailLayout.Main>
        </DetailLayout>
      </main>,
      i18n,
    );
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByText('main content').tagName).toBe('DIV');
    expect(await axeViolations(container, 'light')).toEqual([]);
  });

  it('DST-014: Main as="main" opts in to the landmark', () => {
    renderUi(
      <DetailLayout>
        <DetailLayout.Main as="main">main content</DetailLayout.Main>
      </DetailLayout>,
      i18n,
    );
    expect(screen.getByRole('main')).toHaveTextContent('main content');
  });

  it('DST-014: the stacked variant has no two-column grid', () => {
    renderUi(
      <DetailLayout variant="stacked">
        <DetailLayout.Main>main content</DetailLayout.Main>
      </DetailLayout>,
      i18n,
    );
    expect(screen.getByText('main content').parentElement?.className).not.toContain('lg:grid-cols');
  });
});

describe('PrimaryActionBar', () => {
  it('DST-035: two primaries render one primary, demote the other and log a development error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderUi(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary>Reserve</PrimaryActionBar.Primary>
        <PrimaryActionBar.Primary>Approve</PrimaryActionBar.Primary>
      </PrimaryActionBar>,
      i18n,
    );
    const reserve = screen.getByRole('button', { name: 'Reserve' });
    const approve = screen.getByRole('button', { name: 'Approve' });
    expect(reserve).toHaveAttribute('data-primary', 'true');
    expect(approve).not.toHaveAttribute('data-primary');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('DST-035: the primary is 48 px high and first in tab order', async () => {
    const user = userEvent.setup();
    renderUi(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary>Reserve</PrimaryActionBar.Primary>
        <PrimaryActionBar.Secondary>Edit</PrimaryActionBar.Secondary>
      </PrimaryActionBar>,
      i18n,
    );
    expect(screen.getByRole('button', { name: 'Reserve' }).className).toContain('h-12');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Reserve' })).toHaveFocus();
  });

  it('DS-039: the overflow trigger is named from the catalogue, and a caller label overrides it', () => {
    renderUi(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary>Reserve</PrimaryActionBar.Primary>
        <PrimaryActionBar.Overflow>
          <span>item</span>
        </PrimaryActionBar.Overflow>
        <PrimaryActionBar.Overflow label="Custom">
          <span>item</span>
        </PrimaryActionBar.Overflow>
      </PrimaryActionBar>,
      i18n,
    );
    expect(screen.getByRole('button', { name: 'More actions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Custom' })).toBeInTheDocument();
  });

  it('DST-090: a failed command shows "Not accepted: reason" in .Status next to the primary', async () => {
    const { container } = renderUi(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary>Reserve</PrimaryActionBar.Primary>
        <PrimaryActionBar.Status status="rejected" reason="Item no longer available" />
      </PrimaryActionBar>,
      i18n,
    );
    expect(document.querySelector('[data-status-chip]')).toHaveTextContent('Not accepted: Item no longer available');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await expectAxeClean(container);
  });

  it('DST-036: a disabled primary with a reason keeps focus, shows the reason and points aria-describedby at it', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { container } = renderUi(
      <PrimaryActionBar>
        <DisabledReason variant="summary">
          <DisabledReason.Target>
            <PrimaryActionBar.Primary onClick={onClick}>Reserve</PrimaryActionBar.Primary>
          </DisabledReason.Target>
          <DisabledReason.Text>Needs connection</DisabledReason.Text>
        </DisabledReason>
      </PrimaryActionBar>,
      i18n,
    );
    await user.tab();
    const button = screen.getByRole('button', { name: 'Reserve' });
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    const reason = screen.getByText('Needs connection');
    expect(reason).toBeVisible();
    expect(button.getAttribute('aria-describedby')).toBe(reason.id);
    await user.click(button);
    await user.keyboard('{Enter}');
    expect(onClick).not.toHaveBeenCalled();
    await expectAxeClean(container);
  });

  it('DST-035: pending turns the primary label into the pending verb and blocks a second click', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    renderUi(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary pending="Reserving…" onClick={onClick}>
          Reserve
        </PrimaryActionBar.Primary>
      </PrimaryActionBar>,
      i18n,
    );
    const button = screen.getByRole('button', { name: 'Reserving…' });
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('DisabledReason', () => {
  it('DST-036: inline reason is visible without hover and does not rely on a tooltip', async () => {
    const { container } = renderUi(
      <DisabledReason variant="inline">
        <DisabledReason.Target>
          <Button>Retire</Button>
        </DisabledReason.Target>
        <DisabledReason.Text>You don't have permission to do this</DisabledReason.Text>
      </DisabledReason>,
      i18n,
    );
    expect(screen.getByText("You don't have permission to do this")).toBeVisible();
    expect(screen.queryByRole('tooltip')).toBeNull();
    await expectAxeClean(container);
  });
});

describe('ConfirmDangerous', () => {
  function dialog(onOpenChange = vi.fn(), onConfirm = vi.fn()) {
    return (
      <ConfirmDangerous open onOpenChange={onOpenChange} onConfirm={onConfirm}>
        <ConfirmDangerous.Title>Retire this asset?</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>It leaves the rentable pool and cannot be undone.</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>Retire asset</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    );
  }

  it('DST-037: it is an alertdialog, focus starts on Cancel, Esc cancels and the confirm button names the action', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    renderUi(dialog(onOpenChange), i18n);
    const alert = screen.getByRole('alertdialog');
    expect(alert).toHaveAccessibleName('Retire this asset?');
    expect(within(alert).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(within(alert).getByRole('button', { name: 'Retire asset' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('DST-048: closing it returns focus to the control that opened it', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => { setOpen(true); }}>
            Retire
          </button>
          <ConfirmDangerous open={open} onOpenChange={setOpen} onConfirm={vi.fn()}>
            <ConfirmDangerous.Title>Retire this asset?</ConfirmDangerous.Title>
            <ConfirmDangerous.Consequence>It cannot be undone.</ConfirmDangerous.Consequence>
            <ConfirmDangerous.Cancel />
            <ConfirmDangerous.Confirm>Retire asset</ConfirmDangerous.Confirm>
          </ConfirmDangerous>
        </>
      );
    }
    renderUi(<Harness />, i18n);
    await user.click(screen.getByRole('button', { name: 'Retire' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Retire' })).toHaveFocus();
  });

  it('DST-048: if the opener left the page before close, the Radix default runs and focus is never put on a detached node', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(false);
      const [showOpener, setShowOpener] = useState(true);
      return (
        <>
          {showOpener ? (
            <button type="button" onClick={() => { setOpen(true); }}>
              Retire
            </button>
          ) : null}
          <ConfirmDangerous open={open} onOpenChange={setOpen} onConfirm={() => { setShowOpener(false); }}>
            <ConfirmDangerous.Title>Retire this asset?</ConfirmDangerous.Title>
            <ConfirmDangerous.Consequence>It cannot be undone.</ConfirmDangerous.Consequence>
            <ConfirmDangerous.Cancel />
            <ConfirmDangerous.Confirm>Retire asset</ConfirmDangerous.Confirm>
          </ConfirmDangerous>
        </>
      );
    }
    renderUi(<Harness />, i18n);
    await user.click(screen.getByRole('button', { name: 'Retire' }));
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    const opener = screen.queryByRole('button', { name: 'Retire' });
    expect(opener).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement?.isConnected).toBe(true);
  });

  it('DST-048: a dialog that mounts already open closes cleanly: no remembered opener, so the Radix default runs', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button">Elsewhere</button>
          <ConfirmDangerous open={open} onOpenChange={setOpen} onConfirm={vi.fn()}>
            <ConfirmDangerous.Title>Retire this asset?</ConfirmDangerous.Title>
            <ConfirmDangerous.Consequence>It cannot be undone.</ConfirmDangerous.Consequence>
            <ConfirmDangerous.Cancel />
            <ConfirmDangerous.Confirm>Retire asset</ConfirmDangerous.Confirm>
          </ConfirmDangerous>
        </>
      );
    }
    renderUi(<Harness />, i18n);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement?.isConnected).toBe(true);
  });

  it('DST-037: confirming calls onConfirm', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    renderUi(dialog(vi.fn(), onConfirm), i18n);
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('DST-037: a server-affecting action is disabled with "Needs connection" when offline', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    renderUi(
      <ConfirmDangerous open onOpenChange={vi.fn()} onConfirm={onConfirm} needsConnection>
        <ConfirmDangerous.Title>Retire this asset?</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>It cannot be undone.</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>Retire asset</ConfirmDangerous.Confirm>
      </ConfirmDangerous>,
      i18n,
    );
    const confirm = screen.getByRole('button', { name: 'Retire asset' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Needs connection')).toBeVisible();
    await user.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('DS-037: ConfirmDangerous is axe clean in light and dark', async () => {
    renderUi(dialog(), i18n);
    await expectAxeClean(document.body);
  });
});

describe('form fields', () => {
  it('DST-058: fields say Required or Optional in words, and an invalid field points at its error', async () => {
    const { container } = renderUi(
      <form>
        <Label htmlFor="name" requirement="required">
          Name
        </Label>
        <Input id="name" invalid describedBy="name-error" />
        <p id="name-error">Enter a name</p>
        <Label htmlFor="note" requirement="optional">
          Note
        </Label>
        <Input id="note" />
      </form>,
      i18n,
    );
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('Optional')).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /Name/ });
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAttribute('aria-describedby', 'name-error');
    expect(screen.getByRole('textbox', { name: /Note/ })).not.toHaveAttribute('aria-invalid', 'true');
    await expectAxeClean(container);
  });
});
