import { createI18n } from '@gearlivo/i18n';
import type { I18n, MissingKeyReport } from '@gearlivo/i18n';
import type { HandoverAckView, LinkAcknowledgeResult, LinkClient, LinkOtpRequestResult, LinkOtpVerifyResult, LinkResolveResult } from '@gearlivo/sdk/link';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { takeLinkToken, termsVersionInPath } from '../src/app/link-token.ts';
import { LinkApp } from '../src/routes/link/-link-app.tsx';
import { LinkTerms } from '../src/routes/link/-link-terms.tsx';

const token = 'tok_AbC123-secretTokenValue_0123456789abcdefghi';
const lineId = '66666666-6666-4666-8666-666666666666';

const view: HandoverAckView = {
  rentalLineId: lineId,
  model: 'Dell Latitude 5440',
  serialLast4: '4821',
  dueOn: '2026-12-30',
  accessories: [
    { name: 'Charger', quantity: 1 },
    { name: 'Bag', quantity: 2 },
  ],
  termsVersion: 'v3',
  timeZone: 'Asia/Kolkata',
};

const validResult: LinkResolveResult = { kind: 'valid', orgName: 'Acme Rentals', expiresAt: '2026-12-25T18:29:00.000Z', view };
const otpResult: LinkResolveResult = { kind: 'otp-required', orgName: 'Acme Rentals', maskedContact: 'a•••@•••.in' };

interface Script {
  resolve: LinkResolveResult[];
  requestOtp: LinkOtpRequestResult[];
  verifyOtp: LinkOtpVerifyResult[];
  acknowledge: LinkAcknowledgeResult[];
}

function fakeClient(script: Partial<Script>) {
  const queues = {
    resolve: [...(script.resolve ?? [validResult])],
    requestOtp: [...(script.requestOtp ?? [{ kind: 'sent', maskedContact: 'a•••@•••.in', resendInSeconds: 30 } as const])],
    verifyOtp: [...(script.verifyOtp ?? [])],
    acknowledge: [...(script.acknowledge ?? [{ kind: 'done' } as const])],
  };
  const take = <T,>(queue: T[]): T => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next === undefined) throw new Error('script ran out');
    return next;
  };
  const client = {
    resolve: vi.fn((_token: string, _grant?: string) => Promise.resolve(take(queues.resolve))),
    requestOtp: vi.fn((_token: string) => Promise.resolve(take(queues.requestOtp))),
    verifyOtp: vi.fn((_token: string, _code: string) => Promise.resolve(take(queues.verifyOtp))),
    acknowledge: vi.fn((_token: string, _input: Parameters<LinkClient['acknowledge']>[1]) => Promise.resolve(take(queues.acknowledge))),
  } satisfies LinkClient;
  return client;
}

const missing: MissingKeyReport[] = [];
let consoleSpies: MockInstance[] = [];

async function makeI18n(locale = 'en-IN'): Promise<I18n> {
  const i18n = await createI18n({ locale, hindiEnabled: true, onMissingKey: (report) => missing.push(report) });
  await i18n.enterRoute(['lnk', 'gp']);
  return i18n;
}

async function open(script: Partial<Script>, locale = 'en-IN') {
  const client = fakeClient(script);
  const i18n = await makeI18n(locale);
  const view = render(<LinkApp client={client} i18n={i18n} token={token} />);
  return { client, i18n, ...view };
}

beforeEach(() => {
  missing.length = 0;
  consoleSpies = (['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'table', 'group', 'groupCollapsed'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
});

afterEach(() => {
  for (const spy of consoleSpies) {
    for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain(token);
  }
  vi.restoreAllMocks();
  expect(missing.filter((report) => report.fellBackTo === undefined)).toEqual([]);
});

describe('GP-S10, LNK-S01: the acknowledgement page', () => {
  it('shows the org, device, serial ending, accessories and terms version, and never the token', async () => {
    const { client, container } = await open({});
    expect(await screen.findByRole('heading', { name: 'Confirm you received this device' })).toBeInTheDocument();
    expect(screen.getByText('Acme Rentals')).toBeInTheDocument();
    expect(screen.getByText('Dell Latitude 5440')).toBeInTheDocument();
    expect(screen.getByText(/4821/)).toBeInTheDocument();
    expect(screen.getByText(/Charger and Bag × 2/)).toBeInTheDocument();
    expect(screen.getByText('Terms version v3')).toBeInTheDocument();
    expect(client.resolve).toHaveBeenCalledWith(token, undefined);
    expect(container.innerHTML).not.toContain(token);
    expect(document.title).not.toContain(token);
  });

  it('GP-018: the terms checkbox starts unticked, names the version, and an unticked page sends nothing', async () => {
    const user = userEvent.setup();
    const { client } = await open({});
    const box = await screen.findByRole('checkbox', { name: 'I accept the terms (version v3)' });
    expect(box).not.toBeChecked();
    await user.type(screen.getByRole('textbox', { name: 'Your full name' }), 'Ravi');
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    expect(client.acknowledge).not.toHaveBeenCalled();
    const link = screen.getByRole('link', { name: 'Read the terms' });
    expect(link).toHaveAttribute('href', '/l/terms/v3');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('SHL-036: the shell has no staff navigation, only the language switch and the footer', async () => {
    await open({});
    await screen.findByRole('heading', { name: 'Confirm you received this device' });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByText('Powered by Gearlivo')).toBeInTheDocument();
  });

  it('GP-S10: Confirm is disabled with a reason until the name is entered, then submits the line, name and terms once', async () => {
    const user = userEvent.setup();
    const { client } = await open({});
    const confirm = await screen.findByRole('button', { name: 'I received this' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.click(confirm);
    expect(client.acknowledge).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'Your full name' }), '  Ravi Kumar ');
    expect(screen.getByRole('button', { name: 'I received this' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    expect(client.acknowledge).not.toHaveBeenCalled();
    expect(screen.getByText('Tick the box to accept the terms')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Thank you. Your receipt is recorded.');
    });
    expect(client.acknowledge).toHaveBeenCalledTimes(1);
    const [sentToken, input] = client.acknowledge.mock.calls[0] ?? [];
    expect(sentToken).toBe(token);
    expect(input).toMatchObject({ rentalLineId: lineId, signerName: 'Ravi Kumar', acceptTerms: true });
    expect(input?.commandId).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByRole('heading', { name: 'Done' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'I received this' })).not.toBeInTheDocument();
  });

  it.each<[string, LinkAcknowledgeResult, RegExp]>([
    ['FORBIDDEN', { kind: 'forbidden' }, /can't confirm this device/],
    ['no connection', { kind: 'offline' }, /Check your connection/],
    ['rate limited', { kind: 'rate-limited', retryAfterSeconds: 130 }, /Try again in 3 minutes/],
    ['unexpected', { kind: 'failed' }, /didn't go through/],
    ['VALIDATION_FAILED', { kind: 'validation-failed' }, /Enter your full name to continue/],
  ])('keeps the form and says so on %s', async (_label, result, text) => {
    const user = userEvent.setup();
    await open({ acknowledge: [result] });
    await user.type(await screen.findByRole('textbox', { name: 'Your full name' }), 'Ravi');
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I received this' })).toBeInTheDocument();
  });

  it('INVALID_TRANSITION (already acknowledged) ends on a quiet done page', async () => {
    const user = userEvent.setup();
    await open({ acknowledge: [{ kind: 'already-acknowledged' }] });
    await user.type(await screen.findByRole('textbox', { name: 'Your full name' }), 'Ravi');
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    expect(await screen.findByText('This receipt is already recorded. There is nothing more to do.')).toBeInTheDocument();
  });

  it('a link that has just been used or revoked turns into the neutral page', async () => {
    const user = userEvent.setup();
    await open({ acknowledge: [{ kind: 'invalid' }] });
    await user.type(await screen.findByRole('textbox', { name: 'Your full name' }), 'Ravi');
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    expect(await screen.findByRole('heading', { name: "This link isn't working" })).toBeInTheDocument();
    expect(screen.queryByText('Acme Rentals')).not.toBeInTheDocument();
  });

  it('has no axe violations', async () => {
    const { container } = await open({});
    await screen.findByRole('heading', { name: 'Confirm you received this device' });
    const result = await axe.run(container);
    expect(result.violations).toEqual([]);
  });
});

describe('LNK-S03, SHL-038: the neutral page', () => {
  it('shows exactly the two shell strings, no org name, no action, and the language switch', async () => {
    const { container } = await open({ resolve: [{ kind: 'invalid' }] });
    expect(await screen.findByRole('heading', { name: "This link isn't working" })).toBeInTheDocument();
    expect(screen.getByText('The link may have expired or been replaced. Ask the person who sent it for help.')).toBeInTheDocument();
    expect(screen.queryByText('Acme Rentals')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'हिन्दी' })).toBeInTheDocument();
    expect(container.innerHTML).not.toContain(token);
  });

  it('LNK-036: a rate-limited lookup says how long to wait, in minutes', async () => {
    await open({ resolve: [{ kind: 'rate-limited', retryAfterSeconds: 600 }] });
    expect(await screen.findByRole('heading', { name: 'Too many tries' })).toBeInTheDocument();
    expect(screen.getByText('Too many attempts. Try again in 10 minutes.')).toBeInTheDocument();
  });

  it('SHL-040: no connection shows a retry that asks again, and nothing retries by itself', async () => {
    const user = userEvent.setup();
    const { client } = await open({ resolve: [{ kind: 'offline' }, validResult] });
    expect(await screen.findByRole('heading', { name: 'No connection' })).toBeInTheDocument();
    expect(client.resolve).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Confirm you received this device' })).toBeInTheDocument();
    expect(client.resolve).toHaveBeenCalledTimes(2);
  });
});

describe('LNK-S02: the code step', () => {
  const typeCode = async (user: ReturnType<typeof userEvent.setup>, code: string) => {
    await user.type(await screen.findByRole('textbox', { name: 'Enter your code' }), code);
  };

  it('asks for the code by itself once, shows nothing of the handover, then opens the page with the grant', async () => {
    const user = userEvent.setup();
    const { client } = await open({ resolve: [otpResult, validResult], verifyOtp: [{ kind: 'granted', grant: 'grant-1' }] });
    expect(await screen.findByText('We sent a 6-digit code to a•••@•••.in.')).toBeInTheDocument();
    expect(client.requestOtp).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Dell Latitude 5440')).not.toBeInTheDocument();

    await typeCode(user, '123456');
    expect(await screen.findByRole('heading', { name: 'Confirm you received this device' })).toBeInTheDocument();
    expect(client.verifyOtp).toHaveBeenCalledWith(token, '123456');
    expect(client.resolve).toHaveBeenLastCalledWith(token, 'grant-1');
  });

  it('sends the grant with the acknowledgement', async () => {
    const user = userEvent.setup();
    const { client } = await open({ resolve: [otpResult, validResult], verifyOtp: [{ kind: 'granted', grant: 'grant-2' }] });
    await typeCode(user, '123456');
    await user.type(await screen.findByRole('textbox', { name: 'Your full name' }), 'Ravi');
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    await waitFor(() => {
      expect(client.acknowledge).toHaveBeenCalled();
    });
    expect(client.acknowledge.mock.calls[0]?.[1].grant).toBe('grant-2');
  });

  it('a wrong code shows the error and clears the cells', async () => {
    const user = userEvent.setup();
    await open({ resolve: [otpResult], verifyOtp: [{ kind: 'wrong-code' }] });
    await typeCode(user, '000000');
    expect(await screen.findByText("That code didn't work. Check the latest email or ask for a new code.")).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Enter your code' })).toHaveValue('');
  });

  it('LNK-020: too many wrong codes lock the step and say for how long', async () => {
    const user = userEvent.setup();
    await open({ resolve: [otpResult], verifyOtp: [{ kind: 'rate-limited', retryAfterSeconds: 3600 }] });
    await typeCode(user, '000000');
    expect(await screen.findByText('Too many attempts. Try again in 60 minutes.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Enter your code' })).toBeDisabled();
  });

  it('a rate-limited resend request shows the locked state', async () => {
    await open({ resolve: [otpResult], requestOtp: [{ kind: 'rate-limited', retryAfterSeconds: 120 }] });
    expect(await screen.findByText('Too many attempts. Try again in 2 minutes.')).toBeInTheDocument();
  });

  it('no verified email: says to ask the organization for a new link', async () => {
    await open({ resolve: [otpResult], requestOtp: [{ kind: 'contact-unavailable' }] });
    expect(await screen.findByText("We couldn't send a code. Ask Acme Rentals for a new link.")).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Enter your code' })).not.toBeInTheDocument();
  });

  it('a link that dies at the code step becomes the neutral page', async () => {
    const user = userEvent.setup();
    await open({ resolve: [otpResult], verifyOtp: [{ kind: 'invalid' }] });
    await typeCode(user, '123456');
    expect(await screen.findByRole('heading', { name: "This link isn't working" })).toBeInTheDocument();
  });

  it('LNK-016: when an action answers code-required the page goes back to the code step', async () => {
    const user = userEvent.setup();
    const { client } = await open({ resolve: [validResult, otpResult], acknowledge: [{ kind: 'code-required' }] });
    await user.type(await screen.findByRole('textbox', { name: 'Your full name' }), 'Ravi');
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    expect(await screen.findByRole('textbox', { name: 'Enter your code' })).toBeInTheDocument();
    expect(client.requestOtp).toHaveBeenCalledTimes(1);
  });
});

describe('SHL-059: English and Hindi', () => {
  it('starts in Hindi when the locale is hi-IN and switches back and forth without a reload', async () => {
    const user = userEvent.setup();
    await open({}, 'hi-IN');
    expect(await screen.findByRole('heading', { name: 'पुष्टि करें कि आपको यह डिवाइस मिल गया' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'मुझे यह मिल गया' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'हिन्दी' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'English' }));
    expect(await screen.findByRole('heading', { name: 'Confirm you received this device' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'हिन्दी' }));
    expect(await screen.findByRole('button', { name: 'मुझे यह मिल गया' })).toBeInTheDocument();
  });

  it('every link surface has hi-IN copy: no key falls back to English', async () => {
    const user = userEvent.setup();
    await open({ resolve: [otpResult], verifyOtp: [{ kind: 'granted', grant: 'g' }, { kind: 'wrong-code' }] }, 'hi-IN');
    expect(await screen.findByText('हमने a•••@•••.in पर 6 अंकों का कोड भेजा है।')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'अपना कोड डालें' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'अपना कोड डालें' }), '123456');
    await screen.findByRole('heading', { name: 'आपके डिवाइस की रसीद' });
    expect(missing).toEqual([]);
  });

  it('the neutral page and the no-connection page are in Hindi too', async () => {
    await open({ resolve: [{ kind: 'invalid' }] }, 'hi-IN');
    expect(await screen.findByRole('heading', { name: 'यह लिंक काम नहीं कर रहा' })).toBeInTheDocument();
    expect(missing).toEqual([]);
  });
});

describe('LNK-001, LNK-033: the token stays out of the page', () => {
  it('is never in the document, the title, the address or any console output across the states', async () => {
    const user = userEvent.setup();
    await open({ resolve: [otpResult, validResult], verifyOtp: [{ kind: 'granted', grant: 'g' }] });
    const everywhere = () => {
      expect(document.documentElement.outerHTML).not.toContain(token);
      expect(document.documentElement.outerHTML).not.toContain('tok_');
      expect(document.title).not.toContain(token);
      expect(globalThis.location.href).not.toContain(token);
    };
    everywhere();
    await user.type(await screen.findByRole('textbox', { name: 'Enter your code' }), '123456');
    await user.type(await screen.findByRole('textbox', { name: 'Your full name' }), 'Ravi');
    everywhere();
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms (version v3)' }));
    await user.click(screen.getByRole('button', { name: 'I received this' }));
    await screen.findByText('Thank you. Your receipt is recorded.');
    everywhere();
  });
});

describe('LNK-001, LNK-033: the address rewrite', () => {
  it('takes the token from /l/<token>, rewrites the current entry to /l and leaves the history length alone', () => {
    const calls: unknown[][] = [];
    const history = { replaceState: (...args: unknown[]) => calls.push(args) };
    expect(takeLinkToken({ pathname: `/l/${token}` }, history)).toBe(token);
    expect(calls).toEqual([[null, '', '/l']]);
    const before = globalThis.history.length;
    window.history.pushState(null, '', `/l/${token}`);
    const length = globalThis.history.length;
    expect(takeLinkToken(globalThis.location, globalThis.history)).toBe(token);
    expect(globalThis.location.pathname).toBe('/l');
    expect(globalThis.history.length).toBe(length);
    expect(length).toBe(before + 1);
    expect(globalThis.location.href).not.toContain(token);
  });

  it('leaves /l, the terms page and other paths alone', () => {
    const history = { replaceState: vi.fn() };
    expect(takeLinkToken({ pathname: '/l' }, history)).toBeUndefined();
    expect(takeLinkToken({ pathname: '/l/terms/v3' }, history)).toBeUndefined();
    expect(history.replaceState).not.toHaveBeenCalled();
    expect(termsVersionInPath({ pathname: '/l/terms/v3' })).toBe('v3');
    expect(termsVersionInPath({ pathname: `/l/${token}` })).toBeUndefined();
  });
});

describe('GP-052: the terms page', () => {
  it('shows the clauses of a known version and a plain note for an unknown one', async () => {
    const i18n = await makeI18n();
    const known = render(<LinkTerms i18n={i18n} version="terms-2026-12" />);
    expect(screen.getByRole('heading', { name: 'Equipment rental terms' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '3. Deposit' })).toBeInTheDocument();
    known.unmount();
    render(<LinkTerms i18n={i18n} version="nope" />);
    expect(screen.getByText(/not available here/)).toBeInTheDocument();
  });
});
