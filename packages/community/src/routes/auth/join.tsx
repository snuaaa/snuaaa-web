import { createFileRoute } from '@tanstack/react-router';
import Join from '../../pages/Join';

export const Route = createFileRoute('/auth/join')({
  component: Join,
});
