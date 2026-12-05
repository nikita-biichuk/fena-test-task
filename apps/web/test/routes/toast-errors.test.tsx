import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EMAIL_TYPES } from '@fena-test-task/shared';
import {
  ADMIN_SESSION_ENDED_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  SESSION_ENDED_MESSAGE,
  TOO_MANY_REQUESTS_MESSAGE,
} from '@/shared/api';
import { ADMIN, CUSTOMER, mockApi, ok, problem, renderAt, type FakeResponse } from '../helpers/api';
import { openConfirm } from '../helpers/controls';
import {
  emailPage,
  failedEmail,
  previewOf,
  settingsOf,
  templateOf,
  templatesRoute,
} from '../helpers/fixtures';

const tooMany = problem(429, 'RATE_LIMITED', 'Slow down.');

const refused = (errors: { path?: string; message: string }[]): FakeResponse => ({
  status: 400,
  body: {
    type: 'urn:fena-test-task:problem:validation-failed',
    title: 'Error',
    status: 400,
    detail: 'The request has invalid fields.',
    code: 'VALIDATION_FAILED',
    errors,
  },
});

async function saveSettingsWith(answer: FakeResponse) {
  mockApi({
    user: ADMIN,
    routes: { 'GET /admin/settings': ok(settingsOf()), 'PATCH /admin/settings': answer },
  });
  renderAt('/admin/settings');
  fireEvent.change(await screen.findByLabelText(/Minutes to pay/), { target: { value: '30' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
}

describe('the error toast of saving settings', () => {
  it.each([
    ['a 429', tooMany, TOO_MANY_REQUESTS_MESSAGE],
    ['an ended session', problem(401, 'UNAUTHENTICATED', 'No.'), ADMIN_SESSION_ENDED_MESSAGE],
    ['a lost connection', { networkError: true }, NETWORK_ERROR_MESSAGE],
    [
      'a server failure',
      problem(500, 'INTERNAL', 'Boom'),
      'The settings could not be saved. Nothing was changed. Try again in a moment.',
    ],
  ])('says the shared text for %s', async (_name, answer, text) => {
    await saveSettingsWith(answer);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('shows a refusal that names a field on the field only', async () => {
    await saveSettingsWith(refused([{ path: 'orderExpiryMinutes', message: 'Too big.' }]));
    expect(await screen.findByText('Too big.')).toBeInTheDocument();
    expect(screen.queryByText(/could not be saved/)).not.toBeInTheDocument();
  });
});

async function saveTemplateWith(answer: FakeResponse) {
  mockApi({
    user: ADMIN,
    routes: {
      'GET /admin/templates': templatesRoute(),
      'POST /admin/templates/test/preview': ok(previewOf()),
      'PUT /admin/templates/test': answer,
    },
  });
  renderAt('/admin/templates');
  fireEvent.change(await screen.findByLabelText('Subject'), { target: { value: 'Hi {{name}}' } });
  const save = screen.getByRole('button', { name: 'Save template' });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
}

describe('saving a template that the server refuses', () => {
  const FALLBACK = 'The template could not be saved. Try again in a moment.';

  it('shows a toast when the refusal names no field', async () => {
    await saveTemplateWith(refused([{ message: 'The template is invalid.' }]));
    expect(await screen.findByText(FALLBACK)).toBeInTheDocument();
  });

  it('shows a toast when the refusal names a field the editor has no place for', async () => {
    await saveTemplateWith(refused([{ path: 'type', message: 'Unknown type.' }]));
    expect(await screen.findByText(FALLBACK)).toBeInTheDocument();
  });

  it('shows a toast when the refusal has no list of errors at all', async () => {
    await saveTemplateWith(problem(400, 'VALIDATION_FAILED', 'Nope.'));
    expect(await screen.findByText(FALLBACK)).toBeInTheDocument();
  });

  it('shows the message under the field, and no toast, when it names the subject', async () => {
    await saveTemplateWith(refused([{ path: 'subject', message: 'Unknown variable {{x}}.' }]));
    expect(await screen.findByText('Unknown variable {{x}}.')).toBeInTheDocument();
    expect(screen.queryByText(FALLBACK)).not.toBeInTheDocument();
  });

  it('shows the shared text for a 429', async () => {
    await saveTemplateWith(tooMany);
    expect(await screen.findByText(TOO_MANY_REQUESTS_MESSAGE)).toBeInTheDocument();
  });
});

describe('resetting a template that fails', () => {
  it('shows the shared text for a 429 inside the dialog', async () => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/templates': () =>
          ok({
            templates: EMAIL_TYPES.map((type) =>
              templateOf(type, type === 'test' ? { isCustomized: true, subject: 'Custom' } : {}),
            ),
          }),
        'POST /admin/templates/test/preview': ok(previewOf()),
        'POST /admin/templates/test/reset': tooMany,
      },
    });
    renderAt('/admin/templates');
    await screen.findByDisplayValue('Custom');
    const dialog = await openConfirm(
      screen.getByRole('button', { name: 'Reset to default' }),
      'Reset this template to the default?',
      'Keep my text',
      'Reset to default',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset to default' }));
    expect(await within(dialog).findByText(TOO_MANY_REQUESTS_MESSAGE)).toBeInTheDocument();
  });
});

describe('the error toast of retrying an email', () => {
  it.each([
    ['a 429', tooMany, TOO_MANY_REQUESTS_MESSAGE],
    ['an ended session', problem(403, 'FORBIDDEN', 'No.'), ADMIN_SESSION_ENDED_MESSAGE],
    ['a lost connection', { networkError: true }, NETWORK_ERROR_MESSAGE],
    ['an email that is gone', problem(404, 'NOT_FOUND', 'No.'), 'This email no longer exists.'],
    [
      'a server failure',
      problem(500, 'INTERNAL', 'Boom'),
      'The retry did not go through. Try again in a moment.',
    ],
  ])('says the shared text for %s', async (_name, answer, text) => {
    mockApi({
      user: ADMIN,
      routes: {
        'GET /admin/emails?*': emailPage([failedEmail()]),
        'POST /admin/emails/e1/retry': answer,
      },
    });
    renderAt('/admin/emails');
    fireEvent.click(await screen.findByRole('button', { name: /Retry the order confirmation/ }));
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe('the error toast of logging out', () => {
  async function logOutWith(answer: FakeResponse) {
    mockApi({ user: CUSTOMER, routes: { 'DELETE /auth/session': answer } });
    renderAt('/');
    fireEvent.keyDown(await screen.findByRole('button', { name: /Account menu/ }), {
      key: 'Enter',
    });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Log out' }));
  }

  it.each([
    ['a 429', tooMany, TOO_MANY_REQUESTS_MESSAGE],
    ['a lost connection', { networkError: true }, NETWORK_ERROR_MESSAGE],
    ['an ended session', problem(401, 'UNAUTHENTICATED', 'No.'), SESSION_ENDED_MESSAGE],
  ])('says the shared text for %s', async (_name, answer, text) => {
    await logOutWith(answer);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
