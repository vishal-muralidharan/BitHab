import React from 'react';
import AdminApp from './AdminApp';
import { createAdminClient } from './adminClient';
import { FEATURE_FLAGS } from '../utils/featureFlags';

const client = createAdminClient();

export default function Admin() {
  return <AdminApp client={client} flags={FEATURE_FLAGS} name="BitHab" />;
}
