// Developed by Builtify.

import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { App } from './App';
import { ensureApiConfigured } from './lib/api';
import { AdminToastProvider } from './lib/toast';
import { WorkspacePreferencesBoot } from './lib/preferences';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ImmersiveToursPage } from './pages/ImmersiveToursPage';
import { ReelsPage } from './pages/ReelsPage';
import { VenuesListPage } from './pages/VenuesListPage';
import { DestinationsPage } from './pages/DestinationsPage';
import { VenueBulkImportPage } from './pages/VenueBulkImportPage';
import { VenueEditorPage } from './pages/VenueEditorPage';
import { VenueFiltersPage } from './pages/VenueFiltersPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { EnquiriesListPage } from './pages/EnquiriesListPage';
import { EnquiryDetailPage } from './pages/EnquiryDetailPage';
import { SubscribersListPage } from './pages/SubscribersListPage';
import { LocationsPage } from './pages/LocationsPage';
import { TranslationsPage } from './pages/TranslationsPage';
import { SqlRunnerPage } from './pages/SqlRunnerPage';
import { MessagingPage } from './pages/MessagingPage';
import { CampaignLinksSettingsPage } from './pages/settings/CampaignLinksSettingsPage';
import { CampaignUrlsSettingsPage } from './pages/settings/CampaignUrlsSettingsPage';
import { ReelsSettingsPage } from './pages/settings/ReelsSettingsPage';
import { ApiSourceSettingsPage } from './pages/settings/ApiSourceSettingsPage';
import { ContactSettingsPage } from './pages/settings/ContactSettingsPage';
import { FooterOfficesSettingsPage } from './pages/settings/FooterOfficesSettingsPage';
import { OperationsSettingsPage } from './pages/settings/OperationsSettingsPage';
import { SettingsLayout } from './pages/settings/SettingsLayout';
import { SettingsOverviewPage } from './pages/settings/SettingsOverviewPage';
import { TrackingSettingsPage } from './pages/settings/TrackingSettingsPage';
import { WebsiteSettingsPage } from './pages/settings/WebsiteSettingsPage';
import { SecuritySettingsPage } from './pages/settings/SecuritySettingsPage';
import './index.css';

ensureApiConfigured();

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'venues', element: <VenuesListPage /> },
      { path: 'destinations', element: <DestinationsPage /> },
      { path: 'venues/import', element: <VenueBulkImportPage /> },
      { path: 'venues/new', element: <VenueEditorPage /> },
      { path: 'venues/:id', element: <VenueEditorPage /> },
      { path: 'immersive-tours', element: <ImmersiveToursPage /> },
      { path: 'reels', element: <ReelsPage /> },
      { path: 'venue-filters', element: <VenueFiltersPage /> },
      { path: 'locations', element: <LocationsPage /> },
      { path: 'enquiries', element: <EnquiriesListPage /> },
      { path: 'enquiries/:id', element: <EnquiryDetailPage /> },
      { path: 'subscribers', element: <SubscribersListPage /> },
      {
        path: 'settings',
        element: <SettingsLayout />,
        children: [
          { index: true, element: <SettingsOverviewPage /> },
          { path: 'website', element: <WebsiteSettingsPage /> },
          { path: 'reels', element: <ReelsSettingsPage /> },
          { path: 'api-source', element: <ApiSourceSettingsPage /> },
          { path: 'contact', element: <ContactSettingsPage /> },
          { path: 'footer-offices', element: <FooterOfficesSettingsPage /> },
          { path: 'campaign-links', element: <CampaignLinksSettingsPage /> },
          { path: 'campaign-urls', element: <CampaignUrlsSettingsPage /> },
          { path: 'tracking', element: <TrackingSettingsPage /> },
          { path: 'operations', element: <OperationsSettingsPage /> },
          { path: 'security', element: <SecuritySettingsPage /> },
        ],
      },
      { path: 'settings/sql-runner', element: <SqlRunnerPage /> },
      { path: 'messaging', element: <MessagingPage /> },
      { path: 'translations', element: <TranslationsPage /> },
      { path: 'audit-log', element: <AuditLogPage /> },
    ],
  },
]);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      retry: 1,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AdminToastProvider>
        <WorkspacePreferencesBoot />
        <RouterProvider router={router} />
      </AdminToastProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
