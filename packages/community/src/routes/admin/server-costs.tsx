import { createFileRoute } from '@tanstack/react-router';
import ServerCosts from '../../pages/ServerCosts';

export const Route = createFileRoute('/admin/server-costs')({
  component: ServerCosts,
});
