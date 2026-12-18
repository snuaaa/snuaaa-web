import { createFileRoute } from '@tanstack/react-router';
import SignUpMember from '../../../pages/SignUpMember';
import { redirectIfLoggedIn } from '~/lib/auth';

export const Route = createFileRoute('/auth/signup/member')({
  beforeLoad: redirectIfLoggedIn,
  component: SignUpMember,
});
