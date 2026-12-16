import { createFileRoute } from '@tanstack/react-router';
import SignUpChoice from '../../../pages/SignUpChoice';
import { redirectIfLoggedIn } from '~/lib/auth';

export const Route = createFileRoute('/auth/signup/')({
  beforeLoad: redirectIfLoggedIn,
  component: SignUpChoice,
});
