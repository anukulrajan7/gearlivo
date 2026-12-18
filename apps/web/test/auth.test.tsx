import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createWorld, expectNoMissingKeys, inviteId, stubOnline } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

describe('sign-in (WSP-S01 and WSP-S02 on one page)', () => {
  it('WST-074: a signed-out visit goes to /sign-in and keeps the destination', async () => {
    const world = await createWorld({ signedIn: false });
    world.open('/assets');
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in to Gearlivo' })).toBeInTheDocument();
    expect(world.router?.state.location.pathname).toBe('/sign-in');
    expect(world.router?.state.location.search).toEqual({ redirect: '/assets' });
  });

  it('WST-074: the code cells appear on the same page with the email and Change; the sixth digit signs in with platform web', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ signedIn: false });
    world.open('/sign-in');
    await user.type(await screen.findByRole('textbox', { name: /Work email/ }), 'Ravi@Acme.in');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Enter the 6-digit code we emailed you.')).toBeInTheDocument();
    expect(world.router?.state.location.pathname).toBe('/sign-in');
    expect(screen.getByText('ravi@acme.in')).toBeInTheDocument();
    expect(world.requests.find((request) => request.path === '/auth/code/request')?.body).toEqual({ email: 'ravi@acme.in' });

    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(await screen.findByRole('textbox', { name: /Work email/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByRole('textbox', { name: 'Enter your code' }), '123456');
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    const verify = world.requests.find((request) => request.path === '/auth/code/verify');
    expect(verify?.body).toMatchObject({ email: 'ravi@acme.in', code: '123456', platform: 'web' });
  });

  it('WST-074: a wrong code shows the neutral error and keeps the user on the page', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ signedIn: false });
    world.open('/sign-in');
    await user.type(await screen.findByRole('textbox', { name: /Work email/ }), 'ravi@acme.in');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByRole('textbox', { name: 'Enter your code' }), '999999');
    expect(await screen.findByRole('alert')).toHaveTextContent("That code didn't work.");
    expect(world.router?.state.location.pathname).toBe('/sign-in');
  });

  it('WST-074: the magic link lands on /auth/link?token= and signs in; a bad link says so and offers sign-in', async () => {
    const good = await createWorld({ signedIn: false });
    const view = good.open('/auth/link?token=good-link-token');
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    expect(good.requests.find((request) => request.path === '/auth/magic-link/verify')?.body).toMatchObject({ token: 'good-link-token', platform: 'web' });
    view.unmount();
    const bad = await createWorld({ signedIn: false });
    bad.open('/auth/link?token=nope');
    expect(await screen.findByRole('heading', { level: 1, name: "This sign-in link didn't work" })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('WSP-S01: offline, Send code is disabled with the reason in words; a refused send says so', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ signedIn: false });
    world.open('/sign-in');
    await screen.findByRole('heading', { level: 1, name: 'Sign in to Gearlivo' });
    act(() => {
      stubOnline(false);
    });
    expect(screen.getByRole('button', { name: 'Send code' })).toHaveAccessibleDescription('Needs internet for first sign-in.');
    act(() => {
      stubOnline(true);
    });
    world.server.codeRequestStatus = 429;
    await user.type(screen.getByRole('textbox', { name: /Work email/ }), 'ravi@acme.in');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't send the code.");
  });
});

describe('workspace without an organization (WSP-S04, WSP-056)', () => {
  it('WST-062: a signed-in user with no membership lands on /workspace/new with the create form', async () => {
    const world = await createWorld({ withOrg: false });
    world.open('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Create your workspace' })).toBeInTheDocument();
    expect(world.router?.state.location.pathname).toBe('/workspace/new');
    expect(screen.queryByText("You've been invited")).toBeNull();
  });

  it('WST-063: pending invites for this email show as information cards with no link to a token', async () => {
    const world = await createWorld({ withOrg: false });
    world.server.pendingInvites = [{ inviteId, orgName: 'Northwind Hire', role: 'warehouse', inviterName: 'Anil', expiresAt: '2026-12-30T00:00:00.000Z' }];
    world.open('/workspace/new');
    const section = (await screen.findByRole('heading', { name: "You've been invited" })).closest('section');
    if (section === null) throw new Error('no invites section');
    const cards = within(section);
    expect(cards.getByText('Anil invited you to Northwind Hire as Warehouse.')).toBeInTheDocument();
    expect(cards.getByText('Open the invite link in your email to join.')).toBeInTheDocument();
    expect(cards.queryByRole('link')).toBeNull();
  });

  it('WSP-S04: the Terms box gates Create; ticking it sends org.create to /account/commands and lands on Home with the empty state', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ withOrg: false });
    world.open('/workspace/new');
    await user.type(await screen.findByRole('textbox', { name: /Business name/ }), 'Acme Rentals');
    const create = screen.getByRole('button', { name: 'Create workspace' });
    expect(create).toHaveAccessibleDescription('Tick the box to accept the Terms.');
    await user.click(create);
    expect(world.requests.some((request) => request.path === '/account/commands')).toBe(false);
    await user.click(screen.getByRole('checkbox', { name: /I accept the Terms of Service/ }));
    await user.click(screen.getByRole('button', { name: 'Create workspace' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    const sent = world.requests.find((request) => request.path === '/account/commands');
    const envelope = (sent?.body as { commands: { type: string; payload: Record<string, unknown>; command_id: string }[] }).commands[0];
    expect(envelope?.type).toBe('org.create');
    expect(envelope?.payload).toEqual({
      name: 'Acme Rentals',
      timezone: 'Asia/Kolkata',
      businessContactEmail: 'ravi@acme.in',
      startChoice: 'my_file',
      termsAccepted: true,
    });
    expect(screen.getByText('Your workspace is ready')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a model' })).toHaveAttribute('href', '/assets/models');
    expect(screen.getByRole('link', { name: 'Add an asset' })).toHaveAttribute('href', '/assets/new');
  });

  it('DST-058: a submit with two invalid fields moves focus to the error summary, links each error to its field, and writes Required and Optional in words', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ withOrg: false });
    world.open('/workspace/new');
    await screen.findByRole('heading', { level: 1, name: 'Create your workspace' });
    await user.clear(screen.getByRole('textbox', { name: /Business contact email/ }));
    await user.click(screen.getByRole('checkbox', { name: /I accept the Terms of Service/ }));
    await user.click(screen.getByRole('button', { name: 'Create workspace' }));
    const summary = await screen.findByRole('alert');
    await waitFor(() => {
      expect(summary).toHaveFocus();
    });
    expect(summary).toHaveTextContent('Fix 2 problems to continue');
    for (const name of [/Business name/, /Business contact email/]) {
      const field = screen.getByRole('textbox', { name });
      expect(field).toHaveAttribute('aria-invalid', 'true');
      const describedBy = field.getAttribute('aria-describedby');
      expect(describedBy).not.toBeNull();
      expect(document.getElementById(describedBy ?? '')?.textContent).not.toBe('');
    }
    expect(screen.getByText('Business name').closest('label')).toHaveTextContent('Required');
    expect(screen.getByText('Business phone').closest('label')).toHaveTextContent('Optional');
    expect(document.body.textContent).not.toContain('*');
    expect(world.requests.some((request) => request.path === '/account/commands')).toBe(false);
  });

  it('DST-044: with no connection the create button says "Needs connection"', async () => {
    const world = await createWorld({ withOrg: false });
    world.open('/workspace/new');
    await screen.findByRole('heading', { level: 1, name: 'Create your workspace' });
    act(() => {
      stubOnline(false);
    });
    expect(screen.getByRole('button', { name: 'Create workspace' })).toHaveAccessibleDescription('Needs connection');
  });

  it('DST-046: the primary action of the sign-in page renders at the 48 px size', async () => {
    const world = await createWorld({ signedIn: false });
    world.open('/sign-in');
    expect(await screen.findByRole('button', { name: 'Send code' })).toHaveClass('h-12');
  });
});

describe('accept invite (WSP-S05)', () => {
  const token = 'invite-token-with-twenty-plus-chars';

  it('WSP-S05: a signed-out visitor sees the invite and a Sign in to join link that keeps the invite URL', async () => {
    const world = await createWorld({ signedIn: false });
    world.server.invitePreviews[token] = { valid: true, orgName: 'Northwind Hire', role: 'warehouse', inviterName: 'Anil' };
    world.open(`/invite/${token}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Anil invited you to Northwind Hire as Warehouse.' })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Sign in to join' });
    expect(link.getAttribute('href')).toContain(encodeURIComponent(`/invite/${token}`));
  });

  it('WST-012: an unknown token shows the neutral invalid page', async () => {
    const world = await createWorld({ signedIn: false });
    world.open('/invite/unknown-token');
    expect(await screen.findByText('This invite is no longer valid. Ask your admin for a new one.')).toBeInTheDocument();
  });

  it('WST-011: a signed-in user ticks the Terms and joins through member.acceptInvite, then lands on Home', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ withOrg: false });
    world.server.invitePreviews[token] = { valid: true, orgName: 'Northwind Hire', role: 'warehouse', inviterName: 'Anil' };
    world.open(`/invite/${token}`);
    expect(await screen.findByText('Signed in as ravi@acme.in')).toBeInTheDocument();
    const join = screen.getByRole('button', { name: 'Join Northwind Hire' });
    expect(join).toHaveAccessibleDescription('Tick the box to accept the Terms.');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Join Northwind Hire' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument();
    const sent = world.requests.find((request) => request.path === '/account/commands');
    const envelope = (sent?.body as { commands: { type: string; payload: unknown }[] }).commands[0];
    expect(envelope).toMatchObject({ type: 'member.acceptInvite', payload: { token, termsAccepted: true } });
  });

  it('WST-011: an email mismatch shows the generic message and offers to sign in with the other email', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ withOrg: false });
    world.server.invitePreviews[token] = { valid: true, orgName: 'Northwind Hire', role: 'warehouse', inviterName: null };
    world.server.commandRejection = 'INVITE_EMAIL_MISMATCH';
    world.open(`/invite/${token}`);
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Join Northwind Hire' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This invite was sent to a different email address.');
    expect(screen.getByRole('button', { name: 'Sign in with that email' })).toBeInTheDocument();
  });
});

describe('profile (WSP-S11)', () => {
  it('WSP-026, WSP-S11: the display name saves through profile.update and says so; the language list holds only the locale the office web ships (English)', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    world.open('/account');
    const name = await screen.findByRole('textbox', { name: /Display name/ });
    await user.clear(name);
    await user.type(name, 'Ravi K');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Profile saved')).toBeInTheDocument();
    const sent = world.requests.find((request) => request.path === '/v1/commands/batch');
    expect((sent?.body as { commands: { type: string; payload: unknown }[] }).commands[0]).toMatchObject({ type: 'profile.update', payload: { displayName: 'Ravi K' } });
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    for (const other of ['हिन्दी', 'తెలుగు', 'தமிழ்', 'ಕನ್ನಡ', 'मराठी', 'বাংলা']) expect(screen.queryByText(other)).toBeNull();
  });
});
