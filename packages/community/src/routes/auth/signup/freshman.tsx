import { createFileRoute } from '@tanstack/react-router';
import SignUpFreshman from '../../../pages/SignUpFreshman';
import { redirectIfLoggedIn } from '~/lib/auth';

export const Route = createFileRoute('/auth/signup/freshman')({
  beforeLoad: redirectIfLoggedIn,
  component: SignUpFreshman,
});
