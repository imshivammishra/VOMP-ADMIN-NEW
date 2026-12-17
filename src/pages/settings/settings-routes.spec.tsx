// Developed by Builtify.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    adminSettings: vi.fn(),
    updateAdminSettings: vi.fn(),
    adminSettingsEnvStatus: vi.fn(),
    adminFooterPopularCities: vi.fn(),
    updateAdminFooterPopularCities: vi.fn(),
    adminListLocationCities: vi.fn(),
    adminContactOffices: vi.fn(),
    createAdminContactOffice: vi.fn(),
    updateAdminContactOffice: vi.fn(),
    deleteAdminContactOffice: vi.fn(),
    adminCampaignLinks: vi.fn(),
    createAdminCampaignLink: vi.fn(),
    updateAdminCampaignLinkActivation: vi.fn(),
  },
}));

vi.mock('@vomp/sdk', () => ({
  api: apiMock,
}));

import { AdminToastProvider } from '@/lib/toast';
import { useAuthStore } from '@/lib/auth-store';
import { ApiSourceSettingsPage } from './ApiSourceSettingsPage';
import { CampaignLinksSettingsPage } from './CampaignLinksSettingsPage';
import { ContactSettingsPage } from './ContactSettingsPage';
import { FooterOfficesSettingsPage } from './FooterOfficesSettingsPage';
import { OperationsSettingsPage } from './OperationsSettingsPage';
import { SettingsLayout } from './SettingsLayout';
import { SettingsOverviewPage } from './SettingsOverviewPage';
import { SETTINGS_SECTION_KEYS, buildSettingsUpdateItems, EMPTY_SETTINGS_STATE } from './settings-helpers';
import { TrackingSettingsPage } from './TrackingSettingsPage';
import { WebsiteSettingsPage } from './WebsiteSettingsPage';

type SettingItem = { key: string; value: unknown };

const defaultSettingsValues = Object.fromEntries(
  buildSettingsUpdateItems({
    ...EMPTY_SETTINGS_STATE,
    enquiryTeamWhatsApp: '919462460555',
    supportPhone: '+91 94624 60555',
    supportEmail: 'hello@venueonmyplate.test',
    supportAddress: 'Venue On My Plate support desk, India',
    supportWhatsAppMessage: 'Hi, I need a private quote.',
    gtmContainerId: 'GTM-NH54V32V',
    ga4MeasurementId: 'G-R19CBBBHST',
    metaPixelId: '1498345655072454',
    googleSiteVerification: 'google-site-verification-token',
  }).map((item) => [item.key, item.value]),
);

function makeSettingsResponse(values: Record<string, unknown> = defaultSettingsValues): { items: SettingItem[] } {
  return {
    items: Object.entries(values).map(([key, value]) => ({ key, value })),
  };
}

function makeEnvStatus() {
  return {
    storage: { configured: true, provider: 's3', publicBaseUrlConfigured: true },
    messaging: {
      mailDriver: 'zeptomail',
      zeptomailConfigured: true,
      fromConfigured: true,
      replyToConfigured: true,
      adminAlertsConfigured: true,
      msg91Configured: true,
      senderIdConfigured: true,
      otpTemplateConfigured: true,
    },
    auth: { accessSecretConfigured: true, refreshSecretConfigured: true },
    tracking: { ipSaltConfigured: true },
    nodeEnv: 'development',
  } as const;
}

function makeFooterCities() {
  return {
    items: [
      { id: 'footer-goa', cityId: 'city-goa', cityName: 'Goa', sortOrder: 0 },
      { id: 'footer-udaipur', cityId: 'city-udaipur', cityName: 'Udaipur', sortOrder: 1 },
    ],
  };
}

function makeCityOptions() {
  return {
    items: [
      { id: 'city-jaipur', name: 'Jaipur' },
      { id: 'city-udaipur', name: 'Udaipur' },
      { id: 'city-goa', name: 'Goa' },
    ],
  };
}

function makeContactOffices() {
  return {
    items: [
      {
        id: 'office-udaipur',
        title: 'Registered Office',
        officeTypeLabel: 'Registered office',
        description: 'Handles partner onboarding and local venue support.',
        addressLine1: 'Registered Office, Udaipur',
        addressLine2: 'Shyam Nagar, Sukher',
        city: 'Udaipur',
        state: 'Rajasthan',
        postalCode: '313001',
        country: 'India',
        phone: '+91 94624 60555',
        mapUrl: 'https://maps.example.com/udaipur',
        sortOrder: 0,
        isFeatured: true,
        isActive: true,
      },
    ],
  };
}

function makeCampaignLinks() {
  return {
    items: [
      {
        id: 'campaign-1',
        popup: 'lead',
        utmSource: 'instagram',
        utmMedium: 'paid_social',
        utmCampaign: 'insta_udaipur_summer',
        cityId: 'city-udaipur',
        cityName: 'Udaipur',
        url: 'https://venueonmyplate.in/?popup=lead&utm_source=instagram&utm_medium=paid_social&utm_campaign=insta_udaipur_summer',
        isActive: true,
        createdAt: '2026-06-20T10:00:00.000Z',
      },
    ],
  };
}

function renderSettingsRoute(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  const router = createMemoryRouter(
    [
      {
        path: '/settings',
        element: <SettingsLayout />,
        children: [
          { index: true, element: <SettingsOverviewPage /> },
          { path: 'website', element: <WebsiteSettingsPage /> },
          { path: 'api-source', element: <ApiSourceSettingsPage /> },
          { path: 'contact', element: <ContactSettingsPage /> },
          { path: 'footer-offices', element: <FooterOfficesSettingsPage /> },
          { path: 'campaign-links', element: <CampaignLinksSettingsPage /> },
          { path: 'tracking', element: <TrackingSettingsPage /> },
          { path: 'operations', element: <OperationsSettingsPage /> },
        ],
      },
    ],
    { initialEntries: [initialEntry] },
  );

  const user = userEvent.setup();

  render(
    <QueryClientProvider client={queryClient}>
      <AdminToastProvider>
        <RouterProvider router={router} />
      </AdminToastProvider>
    </QueryClientProvider>,
  );

  return { user, queryClient, router };
}

describe('settings routes', () => {
  let settingsValues: Record<string, unknown>;

  beforeEach(() => {
    settingsValues = { ...defaultSettingsValues };

    apiMock.adminSettings.mockImplementation(async () => makeSettingsResponse(settingsValues));
    apiMock.updateAdminSettings.mockImplementation(async ({ items }: { items: SettingItem[] }) => {
      items.forEach((item) => {
        settingsValues[item.key] = item.value;
      });
      return makeSettingsResponse(settingsValues);
    });
    apiMock.adminSettingsEnvStatus.mockResolvedValue(makeEnvStatus());
    apiMock.adminFooterPopularCities.mockResolvedValue(makeFooterCities());
    apiMock.updateAdminFooterPopularCities.mockImplementation(async ({ cityIds }: { cityIds: string[] }) => ({
      items: cityIds.map((cityId, index) => ({
        id: `footer-${cityId}`,
        cityId,
        cityName: cityId === 'city-jaipur' ? 'Jaipur' : cityId === 'city-udaipur' ? 'Udaipur' : 'Goa',
        sortOrder: index,
      })),
    }));
    apiMock.adminListLocationCities.mockResolvedValue(makeCityOptions());
    apiMock.adminContactOffices.mockResolvedValue(makeContactOffices());
    apiMock.createAdminContactOffice.mockResolvedValue({
      id: 'office-jaipur',
      title: 'Branch Office',
      officeTypeLabel: 'Branch office',
      description: null,
      addressLine1: 'Jaipur office',
      addressLine2: null,
      city: 'Jaipur',
      state: 'Rajasthan',
      postalCode: '302001',
      country: 'India',
      phone: null,
      mapUrl: null,
      sortOrder: 1,
      isFeatured: false,
      isActive: true,
    });
    apiMock.updateAdminContactOffice.mockResolvedValue(makeContactOffices().items[0]);
    apiMock.deleteAdminContactOffice.mockResolvedValue(undefined);
    apiMock.adminCampaignLinks.mockResolvedValue(makeCampaignLinks());
    apiMock.createAdminCampaignLink.mockResolvedValue(makeCampaignLinks().items[0]);
    apiMock.updateAdminCampaignLinkActivation.mockResolvedValue({ ...makeCampaignLinks().items[0], isActive: false });

    useAuthStore.setState({ accessToken: 'token', user: null });
  });

  it('renders settings overview and secondary navigation', async () => {
    renderSettingsRoute('/settings');

    expect(await screen.findByText('Choose a settings area')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Settings sections' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /website/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /api source/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /reels/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /contact & whatsapp/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /footer & offices/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /campaign links/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /campaign urls/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /tracking & analytics/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /operations/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /security/i })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /manage/i })).toHaveLength(10);
  });

  it('switches the website API source between legacy and the new VOMP API', async () => {
    const { user } = renderSettingsRoute('/settings/api-source');

    const defaultRadio = (await screen.findByRole('radio', {
      name: /new vomp api \(default\)/i,
    })) as HTMLInputElement;
    const legacyRadio = screen.getByRole('radio', { name: /legacy api/i }) as HTMLInputElement;
    const customRadio = screen.getByRole('radio', { name: /custom api origin/i }) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;

    expect(defaultRadio.checked).toBe(true);
    expect(legacyRadio.checked).toBe(false);
    expect(saveButton.disabled).toBe(true);

    await user.click(legacyRadio);
    expect(saveButton.disabled).toBe(false);
    await user.click(saveButton);

    await waitFor(() => expect(apiMock.updateAdminSettings).toHaveBeenCalledTimes(1));
    expect(apiMock.updateAdminSettings.mock.calls[0]?.[0]).toEqual({
      items: [{ key: 'website.apiBaseUrl', value: 'https://api.venueonmyplate.in' }],
    });
    await waitFor(() => expect(saveButton.disabled).toBe(true));

    await user.click(customRadio);
    const customInput = (await screen.findByPlaceholderText('https://api.example.com')) as HTMLInputElement;
    await user.clear(customInput);
    await user.type(customInput, 'https://staging-api.venueonmyplate.in/');
    await user.click(saveButton);

    await waitFor(() => expect(apiMock.updateAdminSettings).toHaveBeenCalledTimes(2));
    expect(apiMock.updateAdminSettings.mock.calls[1]?.[0]).toEqual({
      items: [{ key: 'website.apiBaseUrl', value: 'https://staging-api.venueonmyplate.in/' }],
    });
    await waitFor(() => expect(saveButton.disabled).toBe(true));

    await user.click(screen.getByRole('radio', { name: /new vomp api \(default\)/i }));
    await user.click(saveButton);

    await waitFor(() => expect(apiMock.updateAdminSettings).toHaveBeenCalledTimes(3));
    expect(apiMock.updateAdminSettings.mock.calls[2]?.[0]).toEqual({
      items: [{ key: 'website.apiBaseUrl', value: null }],
    });
  });

  it('keeps contact settings scoped to current-section keys and supports discard', async () => {
    const { user } = renderSettingsRoute('/settings/contact');

    const phoneInput = (await screen.findByLabelText('Support phone')) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
    const discardButton = screen.getByRole('button', { name: 'Discard' }) as HTMLButtonElement;

    expect(phoneInput.value).toBe('+91 94624 60555');
    expect(saveButton.disabled).toBe(true);

    await user.clear(phoneInput);
    await user.type(phoneInput, '+91 90000 00000');

    expect(saveButton.disabled).toBe(false);
    expect(discardButton.disabled).toBe(false);

    await user.click(discardButton);

    expect(phoneInput.value).toBe('+91 94624 60555');
    expect(saveButton.disabled).toBe(true);

    await user.clear(phoneInput);
    await user.type(phoneInput, '+91 81111 11111');
    await user.click(saveButton);

    await waitFor(() => expect(apiMock.updateAdminSettings).toHaveBeenCalledTimes(1));
    const payload = apiMock.updateAdminSettings.mock.calls[0]?.[0];
    expect(payload.items.map((item: SettingItem) => item.key)).toEqual(SETTINGS_SECTION_KEYS.contact);
    expect(payload.items).toEqual([
      { key: 'enquiry.teamWhatsApp', value: '919462460555' },
      { key: 'support.phone', value: '+91 81111 11111' },
      { key: 'support.email', value: 'hello@venueonmyplate.test' },
      { key: 'support.address', value: 'Venue On My Plate support desk, India' },
      { key: 'support.whatsappMessage', value: 'Hi, I need a private quote.' },
    ]);
  });

  it('keeps popular city actions and office modal workflows available', async () => {
    const { user } = renderSettingsRoute('/settings/footer-offices');

    expect(await screen.findByText('Footer shortcuts')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: '↑' })[1]!);
    await user.click(screen.getByRole('button', { name: 'Save city order' }));

    await waitFor(() => expect(apiMock.updateAdminFooterPopularCities).toHaveBeenCalledTimes(1));
    expect(apiMock.updateAdminFooterPopularCities.mock.calls[0]?.[0]).toEqual({
      cityIds: ['city-udaipur', 'city-goa'],
    });

    await user.click(screen.getByRole('button', { name: 'Add office' }));
    expect(await screen.findByRole('heading', { name: 'Add office' })).toBeTruthy();

    const officeDialog = screen.getByRole('dialog');
    await user.type(
      officeDialog.querySelector<HTMLInputElement>('input[name="title"]')!,
      'Branch Office',
    );
    await user.type(
      officeDialog.querySelector<HTMLInputElement>('input[name="officeTypeLabel"]')!,
      'Branch office',
    );
    await user.type(
      officeDialog.querySelector<HTMLInputElement>('input[name="city"]')!,
      'Jaipur',
    );
    await user.type(
      officeDialog.querySelector<HTMLInputElement>('input[name="state"]')!,
      'Rajasthan',
    );
    await user.type(
      officeDialog.querySelector<HTMLInputElement>('input[name="country"]')!,
      'India',
    );
    await user.type(
      officeDialog.querySelector<HTMLTextAreaElement>('textarea[name="addressLine1"]')!,
      'Jaipur office',
    );
    await user.click(screen.getByRole('button', { name: 'Create office' }));

    await waitFor(() => expect(apiMock.createAdminContactOffice).toHaveBeenCalledTimes(1));
    expect(apiMock.createAdminContactOffice.mock.calls[0]?.[0]).toMatchObject({
      title: 'Branch Office',
      officeTypeLabel: 'Branch office',
      city: 'Jaipur',
      state: 'Rajasthan',
      country: 'India',
      addressLine1: 'Jaipur office',
    });
  });

  it('keeps campaign link creation available from the dedicated route', async () => {
    const { user } = renderSettingsRoute('/settings/campaign-links');

    expect(await screen.findByText('Ad landing-link builder')).toBeTruthy();
    await user.type(
      screen.getByPlaceholderText('insta_jaipur_monsoon_weddings'),
      'insta_jaipur_monsoon_weddings',
    );
    await user.click(screen.getByRole('button', { name: 'Create link' }));

    await waitFor(() => expect(apiMock.createAdminCampaignLink).toHaveBeenCalledTimes(1));
    expect(apiMock.createAdminCampaignLink.mock.calls[0]?.[0]).toMatchObject({
      popup: 'lead',
      utmSource: 'instagram',
      utmMedium: 'paid_social',
      utmCampaign: 'insta_jaipur_monsoon_weddings',
      landingPage: 'home',
    });
    expect(screen.getByText('Saved campaign links')).toBeTruthy();
  });

  it('keeps tracking and operations controls available on their dedicated routes', async () => {
    renderSettingsRoute('/settings/tracking');

    expect(await screen.findByText('Analytics runtimes and event controls')).toBeTruthy();
    expect(screen.getByPlaceholderText('1498345655072454')).toBeTruthy();
    expect(screen.getByText('Configure event-level toggles')).toBeTruthy();

    renderSettingsRoute('/settings/operations');

    expect(await screen.findByText('Live operational controls')).toBeTruthy();
    expect(
      screen.getByText(/Turning off lead capture prevents new public enquiries from being accepted/i),
    ).toBeTruthy();
    expect(screen.getByLabelText('Accept new enquiries from the public site')).toBeTruthy();
    expect(
      screen.getByLabelText('Send user and admin emails when a new enquiry is received'),
    ).toBeTruthy();
  });

  it('saves both operational toggles from the operations route only', async () => {
    const { user } = renderSettingsRoute('/settings/operations');

    const enquiryEmailsToggle = (await screen.findByLabelText(
      'Send user and admin emails when a new enquiry is received',
    )) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: 'Save changes' });

    expect(enquiryEmailsToggle.checked).toBe(true);

    await user.click(enquiryEmailsToggle);
    await user.click(saveButton);

    await waitFor(() => expect(apiMock.updateAdminSettings).toHaveBeenCalledTimes(1));
    expect(apiMock.updateAdminSettings.mock.calls[0]?.[0]).toEqual({
      items: [
        { key: 'operational.leadCaptureEnabled', value: true },
        { key: 'operational.enquiryEmailsEnabled', value: false },
      ],
    });
  });
});
